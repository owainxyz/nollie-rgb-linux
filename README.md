<p align="center">
  <img src="icons/nollie.svg" width="128" height="128" alt="NollieRGB Linux">
</p>

<h1 align="center">NollieRGB Linux</h1>

<p align="center">
  Open-source Linux app for the Nollie16 RGB controller.<br>
  Lighting zones, startup effects and custom boot sequences, saved straight to the controller.
</p>

<table>
  <tr>
    <td><img src="docs/screenshots/device.png" alt="Device page with the controller, lit ports and LED count"></td>
    <td><img src="docs/screenshots/lighting.png" alt="Lighting page with zones and the effect picker"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/startup.png" alt="Startup page with boot order and custom startups"></td>
    <td><img src="docs/screenshots/ports.png" alt="Ports page with LEDs per port and zone owners"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/settings.png" alt="Settings with style, accent color and LED warmth"></td>
    <td><img src="docs/screenshots/startup-light.png" alt="Startup page in light style with a gold accent"></td>
  </tr>
</table>

Light or dark, with your pick of accent color. Screenshots use a sample setup.

**Contents:** [What it does](#what-it-does) · [Quick start](#quick-start) ·
[Supported devices](#supported-devices) · [Custom startups](#custom-startups) ·
[Installing](#installing) · [Command line](#command-line) · [Configuration](#configuration)

## What it does

- **Lighting zones.** Group any of the 16 ports into zones and give each one of the
  controller's onboard effects, with colors, brightness, speed and size.
- **Startup effects.** Pick what plays when the PC turns on, per zone, from the
  controller's built-in startup effects.
- **Custom startups.** Twelve boot animations rendered on your PC and uploaded to the
  controller, with your own colors and length. See [Custom startups](#custom-startups).
- **Boot order.** Choose what runs on boot (startup effect, a sequence or nothing) and
  what follows it.
- **Ports.** Set the LED count on each output and flash a port to find which strip it is.
- **Warmth.** Pull the blue out of every color you send, so whites look white.
- **Runs on its own.** Everything is saved on the controller, so nothing needs to stay
  running after you close the app.

## Quick start

1. Install from [Installing](#installing), including the udev rule.
2. Plug in the Nollie16 and open **NollieRGB Linux**.
3. Set up zones on **Lighting** and the boot animation on **Startup**, then select **Save**.

## Supported devices

| Device | USB ID | Lighting | Startup | Custom startups | Tested |
|--------|:------:|:--------:|:-------:|:---------------:|:------:|
| Nollie16 | `16d5:2a16` | Yes | Yes | Yes | Yes |
| Nollie16 (alt) | `16d5:4716` | Yes | Yes | Yes | Not yet |
| Nollie16 (alt) | `3061:4716` | Yes | Yes | Yes | Not yet |

If you have tested a device marked **Not yet**, please
[report your results](https://github.com/owainxyz/nollie-rgb-linux/issues) with the output of `nollie --dump`.

## Custom startups

One by one, Build & pop, Supernova, Charge & pop, Ignite, Converge, Cascade, Heartbeat,
Rainbow surge, Sparkle in, Scanner and Power glitch. Hover a card to watch it play, pick two
colors and a length up to 8 seconds, then **Set as startup**. The animation is rendered per
LED and uploaded as the controller's boot sequence, so it plays before the OS loads.

## Installing

### Nix

```sh
nix profile install github:owainxyz/nollie-rgb-linux
```

On NixOS, the flake's module installs the app and the udev rule:

```nix
imports = [ inputs.nollie.nixosModules.default ];
```

### pip

```sh
pip install .
sudo cp 60-nollie.rules /etc/udev/rules.d/
sudo udevadm control --reload && sudo udevadm trigger
```

Needs Python 3.10+ and pywebview with GTK.

## Command line

| Command | What it does |
|---------|--------------|
| `nollie` | Opens the app |
| `nollie --dump` | Prints the controller's saved config as JSON |
| `nollie --startup` | Plays the startup animation now |
| `nollie --reboot` | Reboots the controller |

## Configuration

App settings (style, accent, warmth) live in `~/.config/nollie/prefs.json`. Lighting,
startup and port settings live on the controller.

## Credits

Inspired by [sgtaziz/lian-li-linux](https://github.com/sgtaziz/lian-li-linux).

## License

MIT
