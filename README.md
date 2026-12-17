<p align="center">
  <img src="public/favicon.svg" width="68" height="68" alt="Gleam logo mark" />
</p>

<h1 align="center">Gleam</h1>

<p align="center"><strong>Find what you mean, not just what matches.</strong></p>

<p align="center">
  Search the meaning of a thought across webpages and documents—even when you cannot remember the exact words.
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" />
  <img alt="Vite 6" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" />
  <img alt="Chrome Extension Manifest V3" src="https://img.shields.io/badge/Chrome_Extension-Manifest_V3-4285F4?logo=googlechrome&logoColor=white" />
  <img alt="Gemini 2.5 Flash" src="https://img.shields.io/badge/Google_Gemini-2.5_Flash-8E75B2?logo=googlegemini&logoColor=white" />
  <img alt="Node.js 22.12 or newer" src="https://img.shields.io/badge/Node.js-22.12%2B-339933?logo=nodedotjs&logoColor=white" />
</p>

---

## The problem Gleam solves

People often remember an idea, condition, or consequence without remembering the words used to express it. Traditional find-in-page search depends on exact keywords. On a long article or policy page, a missed synonym can mean repeated searching—or missing the passage altogether.

Gleam lets people search with the meaning they remember. It ranks relevant passages, highlights the sentence that best supports each match, and keeps the original source in view. The model evaluates supplied text; it does not generate an answer in place of the source.

## What you can do with Gleam

- **Search by meaning.** Ask a question or describe a half-remembered detail in natural language.
- **Find evidence in context.** Review ranked source passages and see the selected sentence highlighted in the original page or document.
- **Stay on the webpage.** Use the Chrome extension to search readable text on the page you are viewing.
- **Explore your own material.** Use the React app's example library or paste text you want to search.
- **Keep the model focused.** Gleam sends bounded passages for relevance evaluation, then maps the chosen sentence back to its source text.

## How a search works

1. **Capture text.** The extension collects readable page passages after you open Gleam. In the web app, passages come from the selected example or text you provide.
2. **Send a focused request.** Gleam sends the query and passages to the configured Gleam backend. The backend validates the request and keeps the Gemini API key server-side.
3. **Rank source passages.** Gemini 2.5 Flash evaluates each passage for semantic relevance and selects its strongest supporting sentence.
4. **Return to the source.** Gleam maps the selection to the original text, orders the matches by relevance, and highlights the sentence for review.

### System architecture

```mermaid
flowchart LR
    subgraph Clients[Client interfaces]
        WEB[React app<br/>sample or pasted text]
        EXT[Chrome extension<br/>active webpage]
    end

    subgraph Backend[Gleam backend]
        ROUTE[POST /api/search]
        CHECK[Validate input<br/>IDs, size, passage limits]
        FORMAT[Validate and format model results]
    end

    subgraph Provider[Google AI]
        MODEL[Gemini 2.5 Flash<br/>relevance and sentence selection]
    end

    WEB -->|query and document passages| ROUTE
    EXT -->|query and page passages| ROUTE
    ROUTE --> CHECK --> MODEL
    MODEL -->|structured JSON| FORMAT
    FORMAT -->|ranked results and source sentence| WEB
    FORMAT -->|ranked results and source sentence| EXT
```

The Gemini key stays in the backend environment. It is not sent to either client. The React app and extension use the same search endpoint and response format.

### Search request sequence

```mermaid
sequenceDiagram
    actor Reader
    participant Client as React app or Chrome extension
    participant API as Gleam backend
    participant Gemini as Gemini 2.5 Flash

    Reader->>Client: Enter a natural-language query
    Client->>API: Send query and bounded source passages
    API->>API: Validate request and passage limits
    API->>Gemini: Evaluate passages with server-side credentials
    Gemini-->>API: Return relevance scores and sentence indexes
    API->>API: Validate results and rank matches
    API-->>Client: Return ranked matches and selected sentences
    Client-->>Reader: Highlight the original source for review
```

The backend uses Google's native Gemini `generateContent` API. It asks Gemini for structured JSON containing relevance scores and sentence selections. Gleam validates those results before showing them. Matches are displayed at or above a relevance threshold of `0.58`.

## Technology stack

| Area                 | Technology                                | Role in Gleam                                                                |
| -------------------- | ----------------------------------------- | ---------------------------------------------------------------------------- |
| Web interface        | React 19, Vite 6                          | Interactive search workspace and development/build tooling                   |
| Browser extension    | Chrome Extension Manifest V3              | Page text extraction, popup interface, settings, and source highlighting     |
| Backend              | Node.js 22.12+, native HTTP server        | Local API, request validation, Gemini calls, and development/preview serving |
| Model API            | Google Gemini 2.5 Flash `generateContent` | Semantic passage scoring and supporting-sentence selection                   |
| Hosted API           | Vercel serverless functions               | Deployable `/api/search` and `/api/health` endpoints                         |
| UI icons             | Lucide React                              | Interface iconography                                                        |
| Extension packaging  | `fflate`                                  | Creates the downloadable extension package from an explicit asset allowlist  |
| Tests and formatting | Node.js test runner, Prettier             | Automated checks and consistent formatting                                   |

## Run Gleam locally

### Requirements

- Node.js **22.12 or newer** and npm
- A Google AI Studio API key with access to Gemini 2.5 Flash
- Google Chrome, if you want to use the extension

### Install and configure

```bash
git clone https://github.com/your-username/Gleam.git
cd Gleam
npm ci
```

Replace `your-username` with the owner of your GitHub repository. Copy the example environment file:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env`. Add your API key to `.env`:

```dotenv
GEMINI_API_KEY=your_gemini_api_key
```

Keep `.env` private. It is ignored by Git. Never put the Gemini key in the extension, browser code, a `VITE_` variable, or a committed file.

### Start the app and backend

```bash
npm run dev
```

Open [http://127.0.0.1:4199](http://127.0.0.1:4199). The development command starts the React/Vite interface and the local API together. Leave the terminal running while using the app or extension. Check backend configuration at [http://127.0.0.1:4199/api/health](http://127.0.0.1:4199/api/health).

### Load the Chrome extension

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select the repository's `extension/` folder—the one containing `manifest.json`.
3. Pin Gleam from Chrome's extensions menu.
4. Open the extension's **Options** page. Set the server URL to `http://127.0.0.1:4199`, leave the access token blank for local use, and save the connection.
5. Open a regular webpage and click Gleam. You can also use the extension shortcut shown in the Options page.

After reloading or updating the extension, refresh the webpage before opening Gleam again. Existing page scripts are invalidated when Chrome reloads an extension.

## Deploy the backend

The repository includes Vercel configuration and API functions. To deploy, import the repository into Vercel with the project root as the root directory and add these environment variables:

- `GEMINI_API_KEY` — authenticates requests to Gemini.
- `GLEAM_ACCESS_TOKEN` — protects the deployed search endpoint.

Set the deployed HTTPS origin and the same access token in the extension's Options page. Production requests fail closed when `GLEAM_ACCESS_TOKEN` is not configured. The local development server permits a blank access token by default.

A shared public service needs user authentication, rate limits, quotas, and a billing model. Gleam is designed for a personal deployment or a small trusted group; those public-service controls are not included.

## Engineering decisions

- **Source-grounded retrieval instead of generated answers:** Gleam returns the relevant original passages so people can inspect the evidence themselves.
- **Server-side credentials:** The Gemini key stays in the backend environment and is never sent to extension code.
- **Bounded inputs:** Search accepts up to 160 passages and 60,000 characters, with a 2,200-character limit per passage. Oversized content is skipped or rejected rather than sent without bounds.
- **Validated model output:** The backend checks passage IDs, relevance scores, and sentence indexes before returning results.
- **Exact source mapping:** Sentence ranges are mapped back to the original page text, including text split across inline elements and Unicode content.
- **Explicit package contents:** The extension packager uses an allowlist so local settings, backend code, and credentials are not included in the extension download.

## Data handling and current limits

A search sends **the query and captured page passages** to the configured backend, then to Google's Gemini API. Use Gleam only with text you are comfortable sending to those services. The backend does not intentionally persist or log page text; hosting and model-provider policies still apply.

The extension runs when you invoke it. It does not monitor every page or collect form values, cookies, browsing history, or screenshots. It searches rendered text from supported page elements. Each request is limited to 160 passages, 60,000 characters in total, and 2,200 characters per passage. Very long pages may only be partially searchable.

Chrome system pages, Chrome Web Store pages, built-in PDF viewers, scanned PDFs, cross-origin frames, and shadow-root content are not supported. To search selectable PDF text, copy it into the React app. Scanned PDFs require OCR before their text can be searched.

## Project layout

```text
Gleam/
├── api/                  Vercel API handlers
├── extension/            Manifest V3 extension, settings, and icons
├── public/               Web app brand assets
├── scripts/              Extension packaging
├── server/               Local server, Gemini integration, and text mapping
├── src/                  React app, components, styles, and sample documents
├── tests/                API, passage, sentence mapping, and packaging tests
├── .env.example          Environment variable template
├── package.json          Scripts, dependencies, and runtime requirements
└── README.md
```

## Test and build

```bash
npm test
npm run format:check
npm run build
npm run preview
```

`npm test` runs the project tests with Node's built-in test runner. `npm run build` packages the extension and builds the production web app. `npm run package:extension` creates the extension ZIP in `artifacts/` and the app download asset in `public/`; these generated files are intentionally excluded from the GitHub source archive.

## License

`package.json` declares the project as Apache-2.0. Include the appropriate `LICENSE` file in the repository before distributing the project under that license.
