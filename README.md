# TechLab

![CI](https://github.com/surypratapsingh/techlab-repair-sim/actions/workflows/ci.yml/badge.svg)

**Live:** https://techlab-repair-sim.vercel.app/

A free browser-based 3D lab where you open real phones and a laptop, learn what every part does, and repair broken devices.
Explore, Repair and Sandbox modes simulate removal order, battery safety, part damage, temperature and boot outcomes.
Static site (Vite, React 19, three.js); device content is JSON and progress stays in your browser.

## Run

```
npm install
npm run dev
npm test
npm run build
```

Contributor and agent guide: `CLAUDE.md`. Plan: `plan.md`.

## Devices
Galaxy S23 Ultra, iPhone 12, Pixel 7 and ThinkPad T14. Each is one JSON file in `public/data/devices/`; adding a device needs content only, no engine change.

Hardware facts come from cited teardown sources. All four devices are still marked `draft`: a few components (3 on the S23 Ultra, 1 on the Pixel 7) are not yet checked against teardown photos, so treat part details as a learning aid, not a repair manual.

## Folders
| Folder | What it holds |
|---|---|
| `src/engine/` | Pure simulation rules and the content validator |
| `src/game/`, `src/store/` | XP, levels, achievements, saved progress |
| `src/scene/`, `src/ui/` | 3D view and pages |
| `docs/` | Content pipeline and device research notes |
| `tools/` | Match Score tool that compares the 3D model with photos |

Handoff files for contributors: `plan.md` (goal and milestones), `progress.md` (log, newest first), `decisions.md`, `todo.md` (task board).

## Check before you push
```
npm run typecheck
npm test
npm run build
```
