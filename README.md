# ABHIRAM.EXE

A playable 3D portfolio: a rainy neon city at night (or a sunny one by day) where every building is one of
my projects. Walk, run and jump through it, open each project's live demo and source, kick a ball around the
arena, and explore together with other players.

Built by **Siva Abhiram Veera** (cybersecurity · cloud · AI) for the Embarko Student Challenge.

## What's inside

- **Neon District:** 12 project pavilions + the PLAYER 1 HQ around a plaza, a GitHub explorer that reads
  `api.github.com/users/ABHIRAM5744` live, missions, a map, fast travel and an auto tour.
- **Playgrounds:** Neon Plaza, Mountain Overlook (profile terminal + social links), Harbour Beach (pier, boats,
  volleyball) and Neon Arena (running track, climbable stands, goals and a kickable ball).
- **Day and night:** sunny day, neon dusk, quiet night and a rain storm with real puddle reflections, rain that
  stops under roofs, lightning and wet-street light streaks.
- **Open world (2 km × 2 km):** the city sits in a valley ringed by 250 m mountains. Three highways lead out to
  **Green Valley** (farmland, barns, silos, windmills), **Pine Ridge** (a mountain village of log cabins and a
  chapel) and **Harbour Town** (cottages, docks, fishing boats and a lighthouse on the sea).
- **Cars:** 8 drivable cars (sedan, hatchback, SUV, modelled in Blender with clear-coat paint) parked in the city and the towns, plus city traffic. Press E (or the action button on phones) next to one.
- **Luna:** a golden retriever with a blue collar tag who lives in the city, roams, follows you, runs from cars
  and can be petted.
- **Characters:** four explorer suits (Mixamo X Bot rig + gear modelled in Blender), Bolt the Robot and a Fox.
- **Multiplayer:** create an account (name + password), see other explorers live with name tags and chat with
  them. Accounts and chat are stored in Postgres; passwords are hashed with scrypt.

## Runs on most devices

The game picks a graphics tier at start (low / mid / high) from the GPU, memory, CPU cores and phone vs laptop,
then keeps adjusting resolution and shadow updates to hold the frame rate. Force a tier with `?low`, `?mid` or
`?hq`. What changes per tier: anti-aliasing, shadow map size, bloom, grass and tree counts, rain, draw distance,
reflective vs simple water, terrain detail. Rendering uses chunked instancing, 3-level tree LOD, chunked terrain
LOD, a texel-snapped shadow camera that only covers what is near you, and meshopt-compressed models (8.6 MB → 3 MB).
On phones it opens full screen in landscape and can be added to the home screen.

## Run it locally

```bash
npm install
npm start          # http://localhost:10000  (accounts kept in memory unless DATABASE_URL is set)
npm test           # 23 end-to-end server checks: accounts, sessions, movement, chat, rate limits, file guard
```

The client is plain ES modules (Three.js r170 from jsDelivr), so `index.html` also runs from any static host;
without the server it falls back to solo play.

## Deploy on Render

`render.yaml` is a Render Blueprint: a free Node web service plus a free Postgres database, wired together via
`DATABASE_URL`. In Render: **New → Blueprint → pick this repo → Apply**.

Free-plan limits to know about: the web service sleeps after 15 minutes without visitors (first visit after
that takes about a minute), and Render deletes a free Postgres database 30 days after it is created unless it
is upgraded. When that happens, accounts and chat history are lost.

## Layout

| Path | What |
|---|---|
| `index.html`, `style.css`, `src/` | the game (Three.js, custom engine, UI, multiplayer client) |
| `assets/` | Blender-exported city + gear GLBs, characters, textures, Effekseer runtime |
| `server/` | Node HTTP + WebSocket server, account/session/chat store, self-test |
| `blender/scripts/` | headless Blender scripts that build the city and gear assets |
| `tools/gpu-test/` | Playwright scripts that test the game on a real GPU (fps, locations, black frames) |

## Credits

- City assets and explorer gear: modelled in Blender for this project (`blender/scripts`).
- Explorer rig and clips: "X Bot" by Mixamo (via the three.js examples).
- Bolt the Robot: "RobotExpressive" by Tomás Laulhé (Quaternius), CC0 1.0; modifications by Don McCurdy.
- Fox: model by PixelMannen (CC0 1.0); rigging and animation by tomkranis (CC BY 4.0); glTF conversion by
  @AsoboStudio and @scurest (CC BY 4.0).
- Luna: modelled, rigged and animated in Blender by me, after my own golden retriever.
- Farm, village and harbour buildings, boats and the lighthouse: modelled in Blender for this project.
- Effekseer runtime (MIT), Three.js (MIT).
