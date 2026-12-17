import React from "react";

export default function Logo({ small = false }) {
  return (
    <span className={`logo ${small ? "small" : ""}`}>
      <img
        src={small ? "/favicon.svg" : "/gleam.svg"}
        alt={small ? "" : "Gleam"}
        aria-hidden={small ? "true" : undefined}
      />
    </span>
  );
}
