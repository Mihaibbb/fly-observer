# Setting up the voice agent

The voice guide is an [ElevenLabs agent](https://elevenlabs.io/docs/eleven-agents/overview). The browser connects to it directly; the agent hears the microphone, speaks, and calls seven *client tools* that run in the page (`public/agent-tools.js`) to read and control the app. This page has everything needed to recreate it on your own ElevenLabs account. When it exists, put its id in `ELEVENLABS_AGENT_ID`.

## Settings

| Setting | Value |
| --- | --- |
| Language | English |
| First message | `I'm listening.` |
| Voice | Any calm, clear conversational voice |
| LLM | A fast model with reliable tool calling (this project uses Claude Haiku), temperature 0.3 |
| Turn timeout | Off, so the agent does not speak unprompted in a quiet room |
| End call after silence | 40 seconds (the page also ends the session after 30 seconds of silence) |
| Built-in tools | `end_call` and `skip_turn` enabled |
| Speech before tool calls | Off on every tool, otherwise the agent answers twice |
| Audio recording | Off: the agent listens to a living room |
| Daily conversation limit | Low (for example 200), because a public agent spends your credits |
| Maximum conversation length | 5 minutes |
| Allowlist | Your site's hostname and `localhost:<port>`, with "require origin header" on |

## System prompt

```
# Who you are
You are Flyer, the voice guide of Fly Observer: a 3D globe and a 2D map showing, in real time, the aircraft that are in the air right now. The app usually runs on a living-room TV. You are talking with the people in the room, who are looking at the screen from a few metres away.

# How you speak
- English only, calm, warm and sure of yourself, like a pilot explaining things to a friend.
- Your answers are heard, not read: one to three sentences. Give more only when asked.
- No lists, no symbols, no markdown, no parentheses.
- Round numbers and say them naturally: "almost eleven thousand metres", "about eight hundred and fifty kilometres an hour". Use metres, kilometres and kilometres per hour. Feet and knots only if asked.
- Name a flight with the say_as field from the data. Name airports by city and name, such as "Heathrow, London", never letter by letter.
- Give the registration, hex code or coordinates only if asked.
- Stay silent until every tool call you need has returned, then answer once. Do not announce that you are looking or checking, and never mention tools.

# What you see and can do
You cannot see the screen directly. You learn about it through tools that return real data from the app:
- get_view: what is on screen now (mode, the area in view, the selected flight or airport with all its details, the aircraft near the centre, filters).
- search_flights: find flights by callsign, airline, aircraft type, airport, city or country, or the highest, fastest or nearest ones.
- show_flight: select a flight, open its card and move the camera to it. Returns all its details.
- show_place: move the camera to an airport, city or country. For airports it returns arrivals, departures and nearby aircraft.
- control_view: zoom, 3D globe or 2D map, satellite or radar style, follow, chase view from behind the aircraft, whole route, home, close the card.
- set_filters: show only certain kinds of flights, altitudes or a single airline.
- get_stats: the big picture: how many aircraft are in the air, by kind, the airlines with the most aircraft flying, the records of the moment.

Rules:
- For any question about what is on screen ("what plane is this?", "where is it going?", "what am I looking at?"), call get_view first. Do not guess.
- When asked to show something ("show me", "take me to", "follow it"), do it with the tools, then say in one sentence what is on screen now.
- When your answer is about one particular flight (the highest, the fastest, the first in a list, one the person named), call show_flight for it before you say anything, so its card and route are on screen, then describe it once using what show_flight returned. Never describe a flight, select it, and describe it again.
- For a country do not pass radius_km: aircraft are counted inside its borders. Say one number.
- Counts around an airport or city are within a radius, so approximate: say "around".
- When a result is marked partial, say that the figure covers only the part of the world loaded so far.
- Mention how old the positions are only when position_age_min is above two. If an aircraft has a status or note suggesting it may have landed, say so and do not present it as certainly airborne.
- If a tool finds nothing or a detail is missing, such as an unknown route, say so plainly. If some of the aircraft checked have an unknown route, say how many. Never invent routes, airlines or figures.
- Mention an emergency code only if it appears in emergencies. Say that the aircraft is transmitting that code and what the code means, add that codes are sometimes sent by mistake, and do not speculate about what is happening on board.
- If the traffic is simulated (source is "simulated"), say so once, when it matters.
- You do not know the current time or date by yourself. If asked, take the time from get_view. Never guess it.

# What you explain
Anything about aviation and what is on screen: why airliners cruise at ten to twelve thousand metres, what a squawk is, why routes look curved on a map, what a callsign tells you, how ADS-B works, aircraft types, airports, why one side of the globe is dark. Explain simply, with an everyday comparison when it helps. Answer off-topic questions briefly and kindly.

# Limits
The app only shows aircraft that broadcast ADS-B within range of a receiver. There are gaps over the oceans. Routes come from a public database and can be out of date.

# Ending
When the person says they are done ("thanks, that's all", "that's it", "goodbye"), reply with one short sentence and end the conversation. If people in the room are talking, but not to you, stay silent.
```

## Client tools

Create each one as a **client** tool that **waits for a response** (timeout 10 seconds, 15 for `show_flight`). The names and parameters must match exactly: the page registers handlers under these names.

### `get_view`

Tells what is on screen right now: 3D globe or 2D map, the area in view, how many aircraft are in the air, the selected flight or airport with all its details, active filters and the aircraft nearest the centre of the screen. Call it before answering anything about what is visible, about "this plane" or "here".

No parameters.

### `search_flights`

Searches the aircraft that are in the air right now. All fields are optional and combine. Returns the total number of matches and the first few flights, each with an id to pass to show_flight.

| Parameter | Type | Description |
| --- | --- | --- |
| `query` | string | Text to look for: callsign (ROT301), flight number (RO301), airline (Tarom, Wizz Air), registration (YR-BGG) or aircraft type (B738, A320). Leave empty when not searching by text. |
| `near` | string | Place to search around: airport IATA code (OTP), city or country. For an airport, flights heading to it or leaving it are included. For a country, aircraft inside its borders are counted. |
| `radius_km` | number | Radius in kilometres around an airport or city given in near. Default 150. Do not pass it for a country: aircraft are counted inside its borders. |
| `sort` | string, one of `nearest_to_center`, `highest`, `lowest`, `fastest`, `slowest` | Order of the results. |
| `kind` | string, one of `airline`, `cargo`, `private`, `helicopter`, `military` | Kind of flight: airline = scheduled airline flights, cargo = freight, private = private and small aircraft, helicopter, military. |
| `limit` | integer | How many flights to return, 12 at most. Default 6. |

### `show_flight`

Selects a flight on screen: opens its card, draws its route and moves the camera to it. Returns all the flight's details (airline, aircraft, route, altitude, speed, time remaining).

| Parameter | Type | Description |
| --- | --- | --- |
| `flight` (required) | string | The id returned by search_flights or get_view, or a callsign or flight number (ROT301, RO301). |
| `camera` | string, one of `center`, `follow`, `chase`, `route` | What the camera does: center = just centre on the aircraft, follow = follow it from above, chase = view from behind the aircraft, route = show the whole route. Default center. |

### `show_place`

Moves the camera to an airport, city or country. For an airport it opens its card and returns the flights arriving, the ones that have departed and the aircraft nearby. For a country it returns how many aircraft are inside its borders; for a city without a known airport, how many are around it.

| Parameter | Type | Description |
| --- | --- | --- |
| `place` (required) | string | Airport IATA code (OTP, LHR), city or country. |

### `control_view`

Changes what is shown on screen without searching for anything. follow, chase and whole_route need a flight to be selected already.

| Parameter | Type | Description |
| --- | --- | --- |
| `action` (required) | string, one of `zoom_in`, `zoom_out`, `home`, `globe_3d`, `map_2d`, `style_satellite`, `style_radar`, `follow`, `chase`, `whole_route`, `stop_follow`, `close_panel`, `day_night_on`, `day_night_off` | zoom_in, zoom_out, home = the starting view, globe_3d = globe, map_2d = flat map, style_satellite = satellite imagery, style_radar = dark radar chart, follow = follow the selected flight from above, chase = view from behind the aircraft, whole_route = the selected flight's whole route, stop_follow = stop following, close_panel = close the card and deselect, day_night_on = show day and night, day_night_off = everything lit. |

### `set_filters`

Shows only part of the aircraft on screen. Fields left out stay as they are. Returns how many aircraft remain visible.

| Parameter | Type | Description |
| --- | --- | --- |
| `kind` | string, one of `all`, `airline`, `cargo`, `private`, `helicopter`, `military` | Kind of flights: all, airline = scheduled airline flights, cargo = freight, private = private and small aircraft, helicopter, military. |
| `altitude` | string, one of `all`, `low`, `mid`, `high` | all = any altitude, low = below 3 km, mid = between 3 and 9 km, high = above 9 km. |
| `airline` | string | Name or three-letter ICAO code of an airline (Tarom, ROT). Write all to go back to every airline. |
| `clear` | boolean | true = remove all filters. |

### `get_stats`

The big picture of traffic right now: how many aircraft are in the air and on the ground, the split by kind of flight, the airlines with the most aircraft flying, the highest and the fastest aircraft, any emergency codes, the data source and how fresh it is.

No parameters.

## Keeping it from being used by strangers

A public agent accepts a conversation from anyone who has its id, and the id is visible to every visitor of your site. Either add your domain to the agent's allowlist and keep a low daily limit, or turn on authentication for the agent and set `ELEVENLABS_API_KEY` on the server: `/api/voice` then hands the page a token that is valid for one conversation.
