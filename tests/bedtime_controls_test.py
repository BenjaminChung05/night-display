import re
import unittest
from html.parser import HTMLParser
from pathlib import Path


HTML = (Path(__file__).resolve().parent.parent / "index.html").read_text()


class DocumentStructure(HTMLParser):
    VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self):
        super().__init__()
        self.stack = []
        self.ancestors = {}
        self.errors = []
        self.feed(HTML)

    def handle_starttag(self, tag, attrs):
        element_id = dict(attrs).get("id")
        if element_id:
            self.ancestors[element_id] = [item[1] for item in self.stack]
        if tag not in self.VOID_TAGS:
            self.stack.append((tag, element_id))

    def handle_startendtag(self, tag, attrs):
        pass

    def handle_endtag(self, tag):
        if not self.stack or self.stack[-1][0] != tag:
            self.errors.append(tag)
        else:
            self.stack.pop()


def rule(selector):
    return re.search(re.escape(selector) + r"\s*\{([^}]+)\}", HTML)[1]


def luminance(color):
    channels = [int(color[index:index + 2], 16) / 255 for index in (0, 2, 4)]
    linear = [value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in channels]
    return sum(channel * weight for channel, weight in zip(linear, (0.2126, 0.7152, 0.0722)))


class BedtimeControlsTests(unittest.TestCase):
    def test_html_nesting_remains_balanced(self):
        document = DocumentStructure()
        self.assertEqual(document.errors, [])
        self.assertEqual(document.stack, [])

    def test_visual_display_is_the_only_brightness_filtered_layer(self):
        self.assertNotIn("filter:", rule(".app"))
        self.assertIn("filter: brightness(var(--brightness))", rule(".display-surface"))
        document = DocumentStructure()
        for element in ("mediaBackground", "libraryScene", "nightCanvas", "clockStage", "time", "worldClocks", "weatherRotator"):
            self.assertIn("displaySurface", document.ancestors[element], element)

    def test_controls_and_recovery_ui_are_outside_the_dimmed_layer(self):
        document = DocumentStructure()
        for element in ("controlsToggle", "controls", "brightness", "messageInput", "releaseNotes", "timezoneTooltip"):
            self.assertNotIn("displaySurface", document.ancestors[element], element)
        self.assertIn("app", document.ancestors["controlsToggle"])
        self.assertIn("app", document.ancestors["controls"])

    def test_settings_gear_stays_visible_with_adequate_contrast(self):
        style = rule(".icon-button.controls-toggle")
        self.assertIn("opacity: 1;", style)
        self.assertIn("width: 2.75rem;", style)
        self.assertIn("height: 2.75rem;", style)
        self.assertIn("safe-area-inset-left", style)
        foreground = re.search(r"(?m)^\s*color: #([0-9a-f]{6});", style)[1]
        background = re.search(r"(?m)^\s*background: #([0-9a-f]{6});", style)[1]
        self.assertGreater((luminance(foreground) + 0.05) / (luminance(background) + 0.05), 4.5)
        self.assertIn("outline:", rule(".icon-button.controls-toggle:focus-visible"))

    def test_open_controls_remain_interactive(self):
        style = rule(".controls-open .controls")
        for declaration in ("visibility: visible", "opacity: 1", "pointer-events: auto"):
            self.assertIn(declaration, style)


if __name__ == "__main__":
    unittest.main()
