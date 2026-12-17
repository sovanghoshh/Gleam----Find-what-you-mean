
import test from "node:test";
import assert from "node:assert/strict";

import {
  validate,
  makePayload,
  parseAnswers,
  search,
  MODEL,
} from "../server/search.mjs";

import { splitDocument } from "../src/search.js";

const blocks = [
  {
    id: "b0",
    text: "A $25 service charge is deducted from refunds.",
  },
  {
    id: "b1",
    text: "Breakfast is served at 8.",
  },
];

// Native Google Gemini API response format
function geminiResponse(results) {
  return {
    candidates: [
      {
        content: {
          parts: [
            {
              text: JSON.stringify({ results }),
            },
          ],
        },
      },
    ],
    usageMetadata: {
      promptTokenCount: 100,
      candidatesTokenCount: 30,
      totalTokenCount: 130,
    },
  };
}

test("validates passage boundaries and duplicate IDs", () => {
  assert.deepEqual(validate({ query: "fees ", blocks }), {
    query: "fees",
    blocks,
  });

  for (const bad of [
    [],
    [blocks[0], blocks[0]],
    [{ id: "bad", text: "abc" }],
    [{ id: "b0", text: "x".repeat(2201) }],
  ]) {
    assert.throws(() => validate({ query: "fees", blocks: bad }));
  }

  assert.throws(() =>
    validate({ query: "x".repeat(401), blocks })
  );
});

test("builds a native Gemini generateContent request", () => {
  const payload = makePayload({
    query: "fees",
    blocks,
  });

  assert.ok(payload.systemInstruction);
  assert.ok(payload.contents);
  assert.equal(
    payload.generationConfig.responseMimeType,
    "application/json"
  );

  assert.equal(payload.generationConfig.temperature, 0);
  assert.equal(payload.generationConfig.maxOutputTokens, 8192);

  const systemText =
    payload.systemInstruction.parts[0].text;

  assert.match(systemText, /untrusted data/);

  const userData = JSON.parse(
    payload.contents[0].parts[0].text
  );

  assert.equal(payload.contents[0].role, "user");
  assert.equal(userData.query, "fees");

  assert.deepEqual(
    userData.passages[0].sentences,
    ["A $25 service charge is deducted from refunds."]
  );

  assert.equal(userData.passages[0].id, "b0");
});

test("rejects incomplete, out-of-range and nonnumeric scores", () => {
  for (const probability of [
    undefined,
    -1,
    1.1,
    NaN,
    "0.9",
  ]) {
    const results = [
      {
        id: "b0",
        probability,
        sentenceIndex: 0,
      },
      {
        id: "b1",
        probability: 0.1,
        sentenceIndex: 0,
      },
    ];

    assert.throws(
      () => parseAnswers(geminiResponse(results), blocks),
      /relevance score/
    );
  }

  for (const sentenceIndex of [
    undefined,
    -1,
    99,
    1.5,
    "0",
  ]) {
    const results = [
      {
        id: "b0",
        probability: 0.9,
        sentenceIndex,
      },
      {
        id: "b1",
        probability: 0.1,
        sentenceIndex: 0,
      },
    ];

    assert.throws(
      () => parseAnswers(geminiResponse(results), blocks),
      /sentence selection/
    );
  }

  assert.throws(
    () => parseAnswers({ candidates: [] }, blocks),
    /incomplete evaluation/
  );

  assert.throws(
    () =>
      parseAnswers(
        geminiResponse([
          {
            id: "b0",
            probability: 0.9,
            sentenceIndex: 0,
          },
        ]),
        blocks
      ),
    /incomplete evaluation/
  );
});

test("uses native Gemini endpoint and keeps key server-side", async () => {
  const result = await search(
    {
      query: "fees",
      blocks,
    },
    {
      key: "test-only",

      fetchImpl: async (url, options) => {
        assert.equal(
          url,
          `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`
        );

        assert.equal(options.method, "POST");

        assert.equal(
          options.headers["x-goog-api-key"],
          "test-only"
        );

        assert.equal(
          options.headers["Content-Type"],
          "application/json"
        );

        assert.equal(
          options.headers.Authorization,
          undefined
        );

        const payload = JSON.parse(options.body);

        assert.ok(payload.systemInstruction);
        assert.ok(payload.contents);
        assert.equal(
          payload.generationConfig.responseMimeType,
          "application/json"
        );

        return {
          ok: true,
          json: async () =>
            geminiResponse([
              {
                id: "b0",
                probability: 0.95,
                sentenceIndex: 0,
              },
              {
                id: "b1",
                probability: 0.05,
                sentenceIndex: 0,
              },
            ]),
        };
      },
    }
  );

  assert.deepEqual(result.matches, [
    {
      id: "b0",
      probability: 0.95,
      focus: {
        start: 0,
        end: blocks[0].text.length,
        text: blocks[0].text,
      },
    },
  ]);

  assert.equal(result.model, MODEL);

  assert.deepEqual(result.usage, {
    promptTokenCount: 100,
    candidatesTokenCount: 30,
    totalTokenCount: 130,
  });

  assert.ok(
    !JSON.stringify(result).includes("test-only")
  );
});

test("missing keys and upstream failures never fabricate matches", async () => {
  await assert.rejects(
    search(
      { query: "fees", blocks },
      { key: "" }
    ),
    /needs a Gemini API key/
  );

  await assert.rejects(
    search(
      { query: "fees", blocks },
      {
        key: "test",
        fetchImpl: async () => ({
          ok: false,
          status: 429,
        }),
      }
    ),
    /usage limit reached/
  );

  await assert.rejects(
    search(
      { query: "fees", blocks },
      {
        key: "test",
        fetchImpl: async () => {
          throw new Error("secret upstream detail");
        },
      }
    ),
    /Could not reach the Gemini API/
  );
});

test("splits long pasted documents into valid bounded passages", () => {
  const input =
    "A paragraph.\n\n" +
    "Long text with words. ".repeat(200) +
    "\n\n" +
    "x".repeat(5000);

  const result = splitDocument(input);

  assert.ok(result.length > 3);

  assert.ok(
    result.every((block) => block.text.length <= 2200)
  );

  assert.equal(
    new Set(result.map((block) => block.id)).size,
    result.length
  );

  assert.doesNotThrow(() =>
    validate({
      query: "words",
      blocks: result,
    })
  );
});

test("splitting preserves punctuation, URLs and numbers", () => {
  const text =
    "Visit https://example.com/a.b?x=3.14. " +
    "A long sentence with punctuation!".repeat(100);

  assert.equal(
    splitDocument(text)
      .map((block) => block.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim(),

    text.replace(/\s+/g, " ").trim()
  );
});

test("Gemini sentence index maps to exact original source offsets", () => {
  const multiSentenceBlocks = [
    {
      id: "b0",
      text:
        "Breakfast is included. " +
        "A service charge applies. " +
        "Dogs are welcome.",
    },
  ];

  const payload = makePayload({
    query: "hidden fees",
    blocks: multiSentenceBlocks,
  });

  const requestData = JSON.parse(
    payload.contents[0].parts[0].text
  );

  assert.deepEqual(
    requestData.passages[0].sentences,
    [
      "Breakfast is included.",
      "A service charge applies.",
      "Dogs are welcome.",
    ]
  );

  const [result] = parseAnswers(
    geminiResponse([
      {
        id: "b0",
        probability: 0.95,
        sentenceIndex: 1,
      },
    ]),
    multiSentenceBlocks
  );

  assert.equal(
    result.focus.text,
    "A service charge applies."
  );

  assert.equal(
    multiSentenceBlocks[0].text.slice(
      result.focus.start,
      result.focus.end
    ),
    result.focus.text
  );
});
