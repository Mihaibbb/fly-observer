# Fly Observer

Every aircraft in the air right now, on a 3D globe that unfolds into a 2D map. Built to sit on a living-room TV, with a voice guide you can ask about anything on screen.

Live: https://fly-observer.vercel.app

![Fly Observer in TV mode, following a flight](docs/screenshot.jpg)

No dependencies to install and no build step: plain ES modules, [three.js](https://threejs.org) from a CDN, and a small Node server. You need Node 20.12 or newer.

## What it does

- Shows live traffic from OpenSky, adsb.fi and adsb.lol, coloured by altitude, on a satellite globe with real day and night or on a dark radar-style chart.
- Opens a card for any flight: route, progress, altitude, speed, heading, aircraft type and photo, altitude profile, signal details. You can follow a flight from above or ride behind it.
- Searches flights and airports, filters by altitude, kind of flight and airline, and lists arrivals and departures around an airport.
- TV mode: text sized for reading from the sofa, a clock, full keyboard and remote control, and an autopilot that tours interesting flights when nobody touches it.
- Voice guide ("Hey, Flyer"): answers questions about what is on screen and about aviation, and moves the map for you.

## Run it locally

```
node server.js
```

Open http://localhost:3000. Use another port with `PORT=4000 node server.js`.
`http://localhost:3000/?demo` shows simulated traffic, which is handy for testing without the network.

### The whole world, refreshed often

From a home connection the server asks OpenSky for every aircraft in one request. A global request costs 4 credits.

| OpenSky account | Credits per day | World refresh |
| --- | --- | --- |
| none | 400 | every 15 minutes |
| free | 4,000 | every 90 seconds |

For the free account, create an API client on opensky-network.org and start the server with:

```
OPENSKY_CLIENT_ID=... OPENSKY_CLIENT_SECRET=... node server.js
```

When you zoom in on an area, positions come from adsb.fi (fallback: adsb.lol) every few seconds. Between two world refreshes, positions are estimated from speed and heading; the status line says how old they are.

## TV mode

Open `/?tv` or press `T`. The interface scales with the width of the screen, shows local and UTC time, keeps the screen awake, and hides the pointer and the pointer-only controls after a few seconds. After 45 seconds without input the autopilot takes over: it drifts the globe, picks a notable aircraft, follows it for a while and moves on. Any key stops it.

| Key | Action |
| --- | --- |
| Arrows, `+`, `-` | Move and zoom |
| `Enter` | Select the aircraft nearest the centre of the screen |
| `Escape` or `Backspace` | Close the card |
| `Space` | Start or stop the voice guide |
| `T`, `F`, `M` | TV mode, full screen, 3D or 2D |

`?tv=0` turns TV mode off, and `?auto=20` sets how many seconds of idle time start the autopilot.

The simplest setup is a computer connected to the TV over HDMI, with a microphone and Chrome in full screen. A TV's built-in browser can show the app if it is from the last few years, but TV browsers rarely give a web page a microphone, so do not count on the voice guide there.

## Voice guide

Say "Hey, Flyer", press `Space`, or use the "Ask Flyer" button, then ask in English:

- "What plane is this?"
- "How many aircraft are over Romania?"
- "Take me to Tokyo."
- "Follow it from behind."
- "Why do airliners cruise at eleven thousand metres?"

Flyer can read what is on screen, move the camera, select flights and set filters. Its answers are also shown as subtitles. It stops when you press `Space` or `Escape`, when you say you are done, or after 30 seconds of silence.

Things to know:

- The voice runs on an [ElevenLabs agent](https://elevenlabs.io/docs/eleven-agents/overview). Every minute of conversation is billed to the ElevenLabs account that owns the agent. To use your own, follow [docs/voice-agent.md](docs/voice-agent.md) and set `ELEVENLABS_AGENT_ID`.
- Browsers only allow the microphone on `localhost` or over https. On a plain `http://192.168…` address the guide will not start.
- "Hey, Flyer" uses the browser's speech recognition (Chrome, Edge, Safari). It is on from the start and begins listening after your first key press or click, when the browser asks for the microphone. On Android phones it is on from the start only in TV mode, because recognition there restarts every few seconds with a system sound; the switch next to the voice button turns it on. While it is on, the browser's speech service hears the room. The same switch turns it off, and the choice is remembered.

## Deploy to Vercel

The repository deploys as it is (`vercel.json` is included): static files from `public/`, and the files in `api/` as functions. Set `ELEVENLABS_AGENT_ID` in the project's environment variables if you want the voice guide.

OpenSky refuses requests from cloud servers, so on Vercel the app collects aircraft area by area from adsb.fi and adsb.lol, starting with what is on screen. At one request per second, Europe fills in within 2 to 3 minutes and the whole world in 10 to 15.

## Configuration

All optional, read from the environment or from a `.env` file next to `server.js`.

| Variable | Purpose |
| --- | --- |
| `ELEVENLABS_AGENT_ID` | The ElevenLabs agent behind the voice guide. Without it the voice button reports that the guide is not set up. |
| `ELEVENLABS_API_KEY` | With it, the server requests a one-conversation token for each session, so the agent can be private. The key never reaches the browser. |
| `OPENSKY_CLIENT_ID`, `OPENSKY_CLIENT_SECRET` | OpenSky account, for a faster world refresh. |
| `ADSBLOL_KEY` | adsb.lol key, for a higher daily limit. |
| `CONTACT` | Your contact address, sent in the User-Agent to the data sources. |
| `PORT` | Local port, 3000 by default. |

## Limits

- You see aircraft that broadcast ADS-B within range of a receiver. There are gaps over the oceans.
- Routes come from a public database (adsbdb) and can be out of date. When an aircraft is far from the route found, or flying away from its destination, the app says so and does not draw it.
- adsb.fi and OpenSky allow personal, non-commercial use only. A commercial product needs a paid data source.
- A public agent can be used by anyone who knows its id, on your ElevenLabs credits. Before publishing your own deployment, restrict the agent to your domain (allowlist) or make it private and set `ELEVENLABS_API_KEY`, and set a daily limit.

## Project layout

| Path | Contents |
| --- | --- |
| `public/scene.js` | Globe, map and aircraft (three.js) |
| `public/app.js` | Interface, gestures, cards, map labels |
| `public/tv.js` | TV mode, clock, autopilot |
| `public/voice.js`, `public/voice.css` | Voice button, conversation, subtitles, wake phrase |
| `public/agent-tools.js` | What the voice guide can see and do in the app |
| `public/live.js`, `public/sim.js` | Real and simulated traffic |
| `lib/surse.js` | Every call to the data sources and to ElevenLabs |
| `api/` | The Vercel functions |
| `docs/voice-agent.md` | Prompt and tool definitions for the ElevenLabs agent |

## Credits

Positions: [OpenSky Network](https://opensky-network.org), [adsb.fi](https://adsb.fi) and [adsb.lol](https://adsb.lol) (ODbL). Routes and aircraft: [adsbdb](https://www.adsbdb.com). Photos: [planespotters.net](https://www.planespotters.net). Imagery: NASA Blue Marble and Black Marble. Borders: Natural Earth. Airports: OurAirports. Airlines: OpenFlights. Typefaces: B612 and Michroma.

## License

The code is released under the [MIT License](LICENSE). The data files in `public/data` and the live data sources keep their own terms, listed under Credits and Limits.
