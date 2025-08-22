// This script is injected into the page to extract content.

function getPageContent() {
  // A simple approach: get all text from the body.
  // A more robust solution might use a library like Mozilla's Readability.js
  // to find the main article content.
  return document.body.innerText;
}

chrome.runtime.sendMessage({
  action: "processContent",
  content: getPageContent()
});