# Recording the page for the film

`public/clean.mp4` is a take of the real plugin page with pretend accounts and a pretend
ProxyLane account (nothing leaves the computer).

```sh
bun video/record/serve.mjs &                 # the plugin service on 127.0.0.1:3519
node video/record/record.mjs /tmp/take       # needs playwright and its chromium-headless-shell
cd /tmp/take && ffmpeg -f concat -safe 0 -i list.txt -vf "fps=30,scale=1920:1200:flags=lanczos,format=yuv420p" -c:v libx264 -crf 16 clean.mp4
```

`events.json` gives the take's time of each step; `src/scenes/Product.tsx` cuts the take by those times.
