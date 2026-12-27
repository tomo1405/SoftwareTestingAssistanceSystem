import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";

const server = await preview({ preview: { host: "127.0.0.1", port: 4173, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:4173");
  const python = page.getByLabel("Python executable", { exact: true });
  const heading = name => page.getByRole("heading", { name, exact: true }).waitFor();
  await heading("How to use");
  for (const name of ["Generation", "Execution", "Evaluation", "Home"]) {
    await page.getByRole("navigation").getByRole("button", { name }).click();
    await heading(name === "Home" ? "How to use" : name);
    if (name === "Generation") await python.fill("/tmp/demo/bin/python");
    if (name === "Home") assert.equal(await python.isVisible(), false);
    else assert.equal(await python.inputValue(), "/tmp/demo/bin/python");
    console.log("PASS", name);
  }
} finally {
  await browser?.close();
  await server.close();
}
