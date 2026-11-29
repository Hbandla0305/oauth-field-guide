// Runs before first paint (inlined in the layout). Marks the page as scripted so reveal rules in
// globals.css may hide sections until they scroll in. If the observer has not started within three
// seconds (scripts blocked or failed), the mark comes off again and everything shows.
export const REVEAL_SCRIPT = `(function(){var d=document.documentElement;d.classList.add("js");setTimeout(function(){if(!window.__oauthPilotReveal)d.classList.remove("js")},3000)})()`;
