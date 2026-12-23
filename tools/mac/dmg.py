# Layout of the disk image (settings file of dmgbuild): the app on the left, the Applications folder on the right.
import os.path

app = defines["app"]  # noqa: F821 (given by dmgbuild)
name = os.path.basename(app)
here = os.path.join(os.getcwd(), "tools", "mac")

format = "UDZO"
filesystem = "HFS+"
files = [app]
symlinks = {"Applications": "/Applications"}
# No hide_extensions: it leaves a Finder mark on the app that breaks its signature, and macOS hides ".app" anyway.
icon = os.path.join(app, "Contents", "Resources", "icon.icns")
background = os.path.join(here, "dmg-background.png")  # dmg-background@2x.png is picked up for the sharp screens
window_rect = ((200, 160), (640, 420))
default_view = "icon-view"
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
icon_size = 112
text_size = 13
icon_locations = {name: (170, 185), "Applications": (470, 185)}
