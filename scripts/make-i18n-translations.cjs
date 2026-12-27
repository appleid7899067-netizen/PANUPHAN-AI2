const fs = require("fs");
const path = require("path");
const i18n = require("../src/i18n/translation.json");

const namespace = "openhands";

// { [lang]: { [key]: content } }
const translationMap = {};

Object.entries(i18n).forEach(([key, transMap]) => {
  Object.entries(transMap).forEach(([lang, content]) => {
    if (!translationMap[lang]) {
      translationMap[lang] = {};
    }
    translationMap[lang][key] = content;
  });
});

// Write only when the content actually changed. `npm run dev`/`test`/`build`
// all run this script first; rewriting identical files bumped their mtime
// every start (wasted I/O, and dev-server watchers saw "changes" that
// triggered needless reloads). Minified JSON keeps each ~165KB locale file
// smaller to download and parse on first paint.
function writeFileIfChanged(filePath, content) {
  if (
    fs.existsSync(filePath) &&
    fs.readFileSync(filePath, "utf8") === content
  ) {
    return;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

const localesPath = path.join(__dirname, "../public/locales");

// Remove locale dirs for languages that no longer exist in translation.json.
if (fs.existsSync(localesPath)) {
  for (const entry of fs.readdirSync(localesPath, { withFileTypes: true })) {
    if (entry.isDirectory() && !translationMap[entry.name]) {
      fs.rmSync(path.join(localesPath, entry.name), { recursive: true });
    }
  }
}

// write translation files (minified: shipped to every browser at boot)
Object.entries(translationMap).forEach(([lang, transMap]) => {
  const filePath = path.join(
    __dirname,
    `../public/locales/${lang}/${namespace}.json`,
  );
  writeFileIfChanged(filePath, JSON.stringify(transMap));
});

// write translation key enum
const transKeys = Object.keys(translationMap.en);
const transKeyDeclareFilePath = path.join(
  __dirname,
  "../src/i18n/declaration.ts",
);
writeFileIfChanged(
  transKeyDeclareFilePath,
  `
    // this file generate by script, don't modify it manually!!!
    export enum I18nKey {
    ${transKeys.map((key) => `  ${key} = "${key}",`).join("\n")}
    }`.trim() + "\n",
);
