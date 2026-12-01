// Spoken voice is switched off in every game: the games use sounds only.
// This stub keeps the older games' calls to AGVoice.say() working silently.
window.AGVoice = window.AGVoice || { enabled: false, quality: 'off', say() {}, stop() {}, onChange() {} };
