# GroundTruth AI

> Inject real, up-to-date React documentation directly into your AI chatbot prompts.

## The Problem

AI chatbots generate outdated React code because their training data has a knowledge cutoff. You end up debugging non-existent APIs.

## The Solution

Type `/docs react <query>` in ChatGPT, Claude, or Gemini. The extension fetches the **real** docs and injects them into your prompt.

## Usage

```
/docs react hooks
/docs react useEffect
/docs react server components
```

## How It Works

1. You type `/docs react <query>` and press Enter
2. Extension searches React's official Algolia index for the best matching page
3. Fetches clean Markdown via Jina Reader
4. Injects the documentation into the chat input with an AI-friendly prompt wrapper

## Install

1. Clone this repo
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** → select this folder
5. Open ChatGPT, Claude, or Gemini and try `/docs react hooks`

## Files

```
├── manifest.json    # Chrome Extension Manifest V3
├── background.js    # Algolia search + Jina Reader pipeline
├── content.js       # Command interception + DOM injection
├── config.js        # Shared config (framework data, regex, prompt template)
├── popup.html       # Extension popup UI
├── popup.css        # Popup styles
└── icons/           # Extension icons (16, 48, 128px)
```
