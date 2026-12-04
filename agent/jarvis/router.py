"""Deterministic, full-utterance routes. Ambiguous/multi-step requests go to Groq."""

import re
import unicodedata
from dataclasses import dataclass


@dataclass
class Intent:
    tool: str
    args: dict


EXACT = {
    "system_status": [
        "status",
        "system status",
        "battery",
        "battery status",
        "how much battery is left",
        "laptop status",
        "battery kitni hai",
        "battery batao",
        "system ka status",
        "laptop ka status",
        "बैटरी कितनी है",
        "बैटरी बताओ",
        "सिस्टम स्टेटस",
        "लैपटॉप की स्थिति",
    ],
    "lock_screen": [
        "lock",
        "lock laptop",
        "lock my laptop",
        "lock screen",
        "lock the screen",
        "laptop lock karo",
        "screen lock karo",
        "लैपटॉप लॉक करो",
        "स्क्रीन लॉक करो",
    ],
    "recent_files": [
        "recent files",
        "show recent files",
        "show my recent files",
        "latest files",
        "recent files dikhao",
        "nayi files dikhao",
        "हाल की फाइलें दिखाओ",
        "नई फाइलें दिखाओ",
    ],
    "screenshot": [
        "screenshot",
        "take a screenshot",
        "capture screen",
        "screen capture",
        "screenshot lo",
        "screen ka screenshot lo",
        "स्क्रीनशॉट लो",
        "स्क्रीन की फोटो लो",
    ],
    "clipboard_read": ["read clipboard", "show clipboard", "clipboard padho", "क्लिपबोर्ड पढ़ो"],
    "list_memory": ["show memory", "what do you remember", "memory dikhao", "यादें दिखाओ"],
}
MEDIA = {
    "play_pause": [
        "pause",
        "pause music",
        "resume",
        "resume music",
        "play pause",
        "music pause karo",
        "gaana roko",
        "गाना रोको",
        "संगीत रोक दो",
    ],
    "mute": ["mute", "mute laptop", "mute audio", "unmute", "mute karo", "awaaz band karo", "आवाज़ बंद करो", "म्यूट करो"],
    "next": ["next", "next song", "next track", "agla gaana", "next song chalao", "अगला गाना", "अगला गाना चलाओ"],
    "previous": ["previous song", "previous track", "pichla gaana", "पिछला गाना"],
    "volume_up": [
        "volume up",
        "increase volume",
        "turn up the volume",
        "volume badhao",
        "awaaz badhao",
        "आवाज़ बढ़ाओ",
        "वॉल्यूम बढ़ाओ",
    ],
    "volume_down": [
        "volume down",
        "decrease volume",
        "turn down the volume",
        "volume kam karo",
        "awaaz kam karo",
        "आवाज़ कम करो",
        "वॉल्यूम कम करो",
    ],
}


def normalize(text):
    return unicodedata.normalize("NFKC", text).strip().lower().rstrip(".!?।").strip()


def fast_route(text: str) -> Intent | None:
    original = unicodedata.normalize("NFKC", text).strip()
    text = normalize(text)
    for tool, variants in EXACT.items():
        if text in variants:
            return Intent(tool, {})
    for action, variants in MEDIA.items():
        if text in variants:
            return Intent("media_control", {"action": action})
    patterns = [
        (
            r"(?:set volume to|volume|volume set karo|वॉल्यूम)\s+(\d{1,3})(?:\s*(?:%|percent|प्रतिशत))?",
            "set_volume",
            "level",
        ),
        (
            r"(?:set brightness to|brightness|ब्राइटनेस)\s+(\d{1,3})(?:\s*(?:%|percent|प्रतिशत))?",
            "set_brightness",
            "level",
        ),
        (r"(?:find files? |search files? |files? dhundo |फाइल खोजो )(.+)", "search_files", "query"),
        (r"(?:play |chalao |गाना चलाओ )(.+)", "play_music", "query"),
        (r"(?:search (?:the )?web for |web search |web par dhundo |वेब पर खोजो )(.+)", "search_web", "query"),
        (r"(?:copy |clipboard mein copy karo |कॉपी करो )(.+)", "clipboard_write", "text"),
        (r"(?:open app |app kholo |ऐप खोलो )(.+)", "open_app", "name"),
    ]
    for pattern, tool, key in patterns:
        match = re.fullmatch(pattern, original, flags=re.IGNORECASE)
        if match:
            value = match.group(1)
            return Intent(tool, {key: int(value) if key == "level" else value})
    if text in ("shutdown", "shut down laptop", "laptop band karo", "लैपटॉप बंद करो"):
        return Intent("power", {"action": "shutdown"})
    if text in ("restart", "restart laptop", "laptop restart karo", "लैपटॉप रीस्टार्ट करो"):
        return Intent("power", {"action": "restart"})
    return None
