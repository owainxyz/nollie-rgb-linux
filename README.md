# NollieRGB Linux

Lighting, startup effects and custom boot sequences for the Nollie16 RGB controller on Linux.

Inspired by [sgtaziz/lian-li-linux](https://github.com/sgtaziz/lian-li-linux).

## Install

```sh
nix profile install github:owainxyz/nollie-rgb-linux
```

or `pip install .` and copy `60-nollie.rules` to `/etc/udev/rules.d/`.

Run `nollie`, or `nollie --dump | --startup | --reboot`.

## License

MIT
