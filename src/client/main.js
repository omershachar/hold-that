// Client: screens and battle flow, input -> per-tick commands, sim events -> sound/particles/HUD, camera.
// The rules live in ../sim; this file only reads the world and sends commands to it.
import { DUO } from './duoseat.js'; import { TOGETHER, openTogether, codeIn, gameAt } from './together.js'; // (first: it takes the keys of a player with no mouse before anything here hears them)
import { cleanWardrobe, suitFor, SWATCH } from './wardrobe.js';
import { SHIELD, shielding } from './rig.js';
import * as THREE from 'three';
import '@fontsource/big-shoulders-display/500';
import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/900';
import '@fontsource/ibm-plex-mono/400';
import '@fontsource/ibm-plex-mono/600';
import { readWorld,
  createWorld, armedBody, setCommand, step, drainEvents, emptyCommand, canTakeover, takeoverCandidates, countActive, finishTraining, probe, stateHash, outcome, pushSource, canLetGo, pilotSpread, freezePart, eyeOf,
  flagsOn, carInReach, seatFor, seatNear, vineNear, nearestSurface, overGate, rayAABB, rayEnv, sweepEnv, pushExit, isKick, zoneAlong, isActive, bind, bodyInReach, enemyGateZ, battleDef, isArena, cutTarget, los, nextWeapon, lastWeapon, carries, pickAnchor, canLine, ropeOn,
  playScene, sceneFeeder, SCENES, SCENE, sandboxReset, LOADOUTS, SLOTS, MG, isMixed, armsOf, WEAPONS, gunGap, GRENADE, m24Spread, grenadesOf, DEFAULT_ARMS, KICK_POWER, BODY_REACH, BATTLES, TRAINING, MODES, ARENA_SIDES, OUR_ARMY, DIFF, ORDER_NAMES, H, HX, HY, L, R, EYE, HUB_R, GATE_R, CORRIDOR, GATE_Z, SPHERE_R, MAPS, DEV_MAPS, DEFAULT_MAP, TRIM, GRAV, IMPACT_TIERS, STEP, PUSH_MIN, PUSH_MAX, CHARGE_TIME, TUNE, BLADE, ARC, WHIP, SWING, REVIVE_TIME, REVIVE_REACH, V3, clamp, fmtTime, mapGates,
} from '../sim/index.js';
import { shownWorld, rootWorld, hallTurns } from '../sim/index.js';
import * as SIM_C from '../sim/index.js'; // (the rules' constants, for the debug hook's C, through the sim's public surface)
import { bladePose, bladePoseAt, swordOf, heldSword, hitR, GAME_MIND, GAME_GUNS, braceK, CROUCH, PRONE, SLIDE, swordSide, mainHand, swordOut, twoHands, handsFree, aimAssistConfig, aimAssistHand, newAimAssistState, stepAimAssist, cleanAimAssist } from '../sim/index.js';
import { SET, store, saveSettings, resetSettings, resetSome, on, setExp, baseSettings, takeEveryone, DEFAULTS as SET_DEFAULTS } from './settings.js'; import { SHARED, shareOf, cleanShare } from '../net/share.js'; import { makeSharePage, askEveryone } from './sharepage.js'; import { EXPERIMENTS } from './experiments.js';
import { myPick, picksFor, armToSend, kitLine } from './arms.js';
import { weaponIcon, ROOM_IDS, ARMS_IDS, planSvg } from './chooser.js';
import { MODE_IDS, modeFacts, modePic, startPlan, swordDuel, sizes, stepTeam, fightTeams, TEAM_MAX, bodyStays, bodiesRow, bodiesNormal, minesOpt, commandRoom, fireRateOf } from './setupscreen.js';
import { riverEvent, riverFrame } from './riverplay.js'; import { airFrame } from './airplay.js';
import { peopleFrame, personEvent } from './peopleplay.js';
import { robotFrame, robotEvent } from './robotplay.js';
import { gorillaFrame, gorillaEvent, gorillaUseWord } from './gorillaplay.js';
import { pairTalk } from './pairtalk.js';
import { viewFov, startsAtOnce } from './view.js'; import { cityRoom } from './citylook.js';
import { turnSince, withoutRoll, heldSide, GRIP_VIEW, clearAlong, gripEase, gripOffset, HIDE_AT } from './heldview.js';
import { newThird, stepThird, thirdOff, place as thirdPlace, depthOf, keepOn, narrowOf, strays, railGap, railsOf, ease as thirdEase } from './thirdcam.js';
import { SV, newSurfaceView, resetSurfaceView, stepSurfaceView, levelView, surfaceWay, newClimbWay, climbWay, doubleTap, surfaceTurns, bumpShake } from './surfaceview.js'; import { NEAR } from './nearfade.js';
import { marked } from './signfx.js';
import { makeTally, tally, summarize, standing, remember, insights, tiles as debriefTiles } from './debrief.js';
import { recordTick, recordEvents } from './lastkill.js';
import { SCOPE, sightZoom, canScope, canAim, bladePress, tapSwaps, scopeEase, scopeFov, scopeLook, boltLeft, holdFires } from './scope.js';
import { MARK, markSize, markShown, aimMoved, keepAim, handMarks, lowered, pushLegs } from './aimmark.js'; import { strikeCue } from './strikecue.js';
import { makeHandCue, handTick, handEvent } from './handcue.js';
import { drawHandCue } from './handhud.js';
import { speedFeel } from './speedfeel.js';
import { springTo, springVec, spring, bankOf, BANK, swayOf, SWAY, bob, kick, strideStep, HITPAUSE } from './motion.js';
import { flickBuffer, noteLook, flickOf, swingMove, FLICK, guardFlick } from './swingdir.js';
import { makeKeyLook } from './keylook.js'; import { keyGuard, helpReach, arrowOf } from './nomouse.js';
import { MOUSE_ACTIONS, KEYBOARDS, LEFT_MOUSE, readyFor, settleKeyboard, playKeys, KEY, actionOf, actionsOn, means, quiet, actionsFor, SLOT_ACTIONS, SQUAD_ACTIONS, mirrorKey, isExtra, KEYS_V, keyboardOf, defaultKeys, bringKeys, ownKeys, keepKeys, followKeys, mapOf, plainMap, enterDoes, PAD_MAP, PAD_NOT, padActions, padPreset, padButtonName, padButtonOf, padPlace, padPlaceOf, putPad, setPad, takePad, padFromGroups, padDrop, setKeys, takers, held, keyName, kbd, padName, input, touchName } from './keys.js';
import { BESIDE, updateNote, updateState, reloadOk, NEWS, drawGet, getButton, initBoard, boardHere, NOTE_LINK, initTell, openTell, closeTell, tellSend, tellKey, tellOn, reportNow, sendReport, tellKeeps, hasNotes, openNotes, TELL, startJourney, startExtras, extrasFrame, extrasStep, XAPPS } from './beside.js';
import { VOICE, voiceOn, voiceOff, voiceWords, holdToTalk, letGo, holdToDictate, letGoDictated, hearSamples, voiceMore, talkDrop, earsOpen, FREE, things, understand, sentences, woken, ORDER_KINDS, settleWords, plainWords, matchTyped } from './beside.js';
import { WORDS, say, form, keyCard, keyLabel, gravHint, gravImpact, gravSay, gravityOn, sayIn, tookDown, gravSurfaceKey } from './words.js';
import { creditLists } from './credits.js';
import { lookFor, isLook, contextAct, GESTURE, fingerKind, isDouble, swipeDir, makeTeach, teachTick, learned, thumbSizes, floatStick, makeLookFinger, lookTake, lookMove, lookLift, AIM_FROM } from './touchlook.js';
import { ropesOf } from './hullplan.js';
import { mountable, gunOf, gunState, gunMark, weaponStrip } from './mgview.js';
import { makeGate } from './soundgate.js';
import { renderGuns, addMgBeam, MG_COLOR, mgKick } from './mggun.js';
import { DRAW, drawIn } from './drawin.js';
import { createFirstMinute, FM_STEPS, FM_MATCH, rookieName } from './firstminute.js';
import { FIRST_STEPS, FIRST_BALLS, FIRST_SHOTS, FIRST_READY, FIRST_INTRO, FIRST_GATE_R, FIRST_MARK, hasFlown, guideStar, colourWord } from './firstflight.js';
import { LOGO_MARK } from './logo.js';
import { dlog, enableDiagnostics } from './diag.js';
import { judgeFps, drawAttract, stepDown, displayHz } from './autoquality.js';
import { probeServer } from './net.js';
import { pressLine, letGoLine, ownMove, SAY } from '../net/protocol.js';
import { Audio, Music, MUSIC_HERE } from './audio.js';
import { themeFor } from './score.js';
import {
  canvas, renderer, camera, composer, QUALITY, GFX, applyQuality, setRoom, setStars, setGateColor, setCornerLit, addBeam, addRifleBeam, RIFLE_BEAM, SHOTGUN_BEAM, warmScene, addBurst, fx, vmFlare, setGfxUpgrade, gfxUpgradeOn, setGfxMaterials, gfxMaterialsOn, renderGrenades, beams, emit, ICE, frostBurst, addImpact, setHurtLook,
  updateFx, vmGun, vmLamp, kneeMat, knees, kneeShins, FROZEN_COLOR, renderSoldiers, showPreview, resize, render, clearFx,
  setBlade, drawnBlade, UNSEEN, scene, renderEdits, renderBlades, renderFlags, setFlags, setVents, pulseVents, updateViewModel, mover, wristWatch, watchUp, vmLeftShown, dialOnGlass, swayViewModel, vmSleeveMat, viewModel, renderLines, renderAimMark, addSign, setArcAlpha, slashFlash, stickBlade, throwBack, speedFx, setOverlay
} from './render.js';
import { makeMenuBack, menuShot } from './menuback.js';
import { placeCrates } from './cratedraw.js';
import { armsState } from './cratepick.js';
import { roundsOf, shotgunSpread } from '../sim/index.js';
import { makeTale, tell } from './timeback.js';
import { shotCam, subjectOf, middle } from './shots.js';
import { makeGhost, leave as ghostLeave, reel as ghostReel, TIMES, MIND } from './ghost.js';
import { crateAt, hasCrates, looseNear, canPick, LOOSE, kitOf, magNear, canReclaim, gunInReach } from '../sim/index.js';
import { flagSwing, renderLoose, addTake, magLeft, vmTakeAt, render as drawFrame, gunPlace, canvas as glCanvas, startGuns, VM_LENS, FP_OFF, FP_EYE, PAGE_KEYS } from './render.js'; import { makeAhead, slipOn, idle } from './ahead.js'; import { FEED, sameLine } from './feedline.js';
import { makeWrist } from './wrist.js'; import { makeApps, gridStep, UNDER } from './watchapps.js'; import { tailnetPage } from './tailnet.js'; import { makePhone } from './phone.js'; import { HUE, iconOf } from './watchicons.js';
import { listen, hearing, askToHear } from './voice.js';
import { esc, canRecord } from './util.js';
import { sorryHeard, SORRY_WORDS } from './sorry.js';
import { chaseEvent, policeEvent, chaseFrame, chaseRate, caughtAs, stareAt, PLEAD, rideFrame, noseAt, seatAt, RIDE, isHeld } from './chaseplay.js';
import { gameEvent, gameFrame, gamesAt } from './gameplay.js'; import { SEATED, seatGlide, seatGo, seatTurn, yawTo } from './seatpose.js';
import { pingTo, pinged, pingFrame } from './ping.js';
import { pingPlaces, nearDoor } from './pingway.js'; import { roomEnds, onMapOf } from './greatlook.js';
import { DRV, carAt, clingAt, driveFrame, driverEye, driveEvent } from './driveplay.js';
import { shiftPress, ringStep, makeMineKey, HANDS, SHIFT } from './sbxbehave.js';
import { createCallouts, createOutCauses, whooshTone, airTrack, CALLOUT } from './juice.js';
import { drawMap, nextRange, RANGES } from './tacmap.js'; import { buildCityMap } from './citymap.js';
import { bearing, turned, placeMarks, SPAN, TICK } from './compass.js';
import { pick as pickOf, parts as partsOf, clash, DOES, OVER } from './keyshare.js';
import { stepWide } from './limbcap.js'; import { onHilt } from './gunside.js'; import { makeRunner, begunBy, bindTo, setupCode, readSetup, READY, stepOf, freeSlot, wallMoved, readyChord } from './combos.js'; import { WALL, newWall, wallAble, wallDown, wallStep, wallGoes } from './wallwalk.js'; import { newWallView, resetWallView, viewAble, viewDown, viewStep, viewWay, viewAhead } from './wallview.js'; import { atWall } from './groundpose.js'; import { weightWide, weightEye, landingDip } from './weightgait.js'; import { makeComboPage, makeSetup } from './combopage.js';
import { withGroups, isAway, sideOf, applyKeys, makeKeysEditor, ALWAYS, SHAPES as KEY_SHAPES, COLOURS as KEY_COLOURS, FACES as KEY_FACES, SOLID, SLOTS as KEY_SLOTS, PRESETS as KEY_PRESETS, lookOf, slotOf, cleanKeys, ownLayouts, layoutPick, cleanMine, presetOf, smallPic, keysNow } from './touchkeys.js';
import { iconSvg, iconMask, stepIcon, BUTTON_ICONS, GROUP_ICONS } from './touchicons.js'; import { makeKeyPanel } from './keypanel.js'; import { makePad, KEYS_PAD, BUTTONS as PAD_BUTTONS, splitPlace, placeOf, placesOf as padPlaces, rowsOf, isCombo, comboSlot, HOLD as PAD_HOLD } from './padmap.js'; import { MODS, chord, modOf, splitChord, chordOfKeys, keysOfChord, pressed } from './keychord.js';
import { makeMore } from './touchgroups.js';
import { PANELS, applyLayout, makeEditor, cleanLayout, PRESET_IDS, placesOf, SIZE } from './hudlayout.js';
import { roundsView } from './roundsview.js';
import { changeAt, changePlan, wallKick } from '../sim/index.js';
import { jumpIn, jumpOut, GHOST, copsNow, wantedNow, mayCall } from '../sim/index.js';
import { rollNow, rollLeft, rollEye, rollTuck, pressCounts } from './rollpose.js';
import { keyboardHtml, padHtml, icon as actIcon, FIXED_KEYS, capName } from './keydraw.js'; import { pickModel, copyBattle, standIn, standOut, tend } from './livetry.js'; import { worldOptions, worldConfig } from '../net/config.js';
import { initModes, MSEL, modePlan, openModes } from './modesscreen.js';
import { teaserPlayer, teaserShown, teaserWatched } from './teaser.js';
import { net, connecting, initLobby, MP, LINK, openMp, connectOnce, leaveOnline, backToLobby, showLobby, renderMpBodies, shareLink, joinCode, watchCode, enterByLink } from './lobby.js';
import { $, isTouch } from './page.js';
import { REEL, reelLensOff, REDUCED, reelRifleBeam, reelAhead, reelCamera, reelBegin, reelJump } from './reelshow.js';
import { lkStop, lkBegin, lkEnd, LK, lkCost, lkQuick, lkHas, lkDue, lkFrame, CLIP, lkCamera, clipFrame, lkButtons, lkFront, lkReal, lkDone, lkPlay, clipSave, wireReplay } from './lastfreeze.js';
import { ghostOff, ghostCommand, ghostEnter, INS, inspectZoom, ghostEvents, inspectKey, ghostOut, GHOST_KEYS, ghostAct, ghostTakeHold, ghostIce, ghostDrop, ghostMay, ghostOnMap, ghostSees, backFrame, inspectOff, ghostCamera, inspectCamera, ghostHud, ghostTime, HOOKSHOT, wireGhost } from './ghostplay.js';
import { beginWatch, V, watchLook, watchKey, cycleFollow, toggleFree, toggleWatchList, watchCamera, watchHud, renderWatchList, follow } from './watching.js';
export { state, startBattle, last, startTitle, WATCH_LINK, reelFits, world, attractCamera, colorOfArmy, lockMouse, releaseTouch, keys, showOnly, toTitle, togglePause, LT, manual, SBX, myPilot, label, GH, mySoldier, flashStatus, acc, focusGame, showEnd, handleEvents, gravOn, me, aimForward, aimQ, MORE, CB, P, OPS, lineKeys, goLevel, txt, mySide, PAST, JUMP, DB, feed, dressAll, renderToons, onTakeover, quatFromUpFwdCam, stickDir, pad, turnView, touchGrab, padGrab, flyNext, MB, flyToMenu, touchFiring, _q, X_AXIS, fitFov, FX, handsView, cameraForward, LOOK_RAD, _m4, Y_AXIS, keepInRoom, CAM, _cr, sideForce, Z_AXIS, currentDef, sideNames, gs }; // (parts) what the parts of the game in files of their own read from this one, always as it is now; they write it through a set function
export const setLineKeys = v => { lineKeys = v; };
export const setAcc = v => { acc = v; };
export const setMyPilot = v => { myPilot = v; };
export const setWorld = v => { world = v; };
export const setLast = v => { last = v; };

// your side decides which gate is whose: side 0 comes in at +z and attacks -z, side 1 the reverse
const ENEMY_GATE = V3(), OWN_GATE = V3();
const mySide = () => { const p = me(); return p ? p.side : 0; };
function setSide(side) { ENEMY_GATE.set(0, 0, enemyGateZ(side)); OWN_GATE.set(0, 0, GATE_Z[side]); }
setSide(0);
const Y_AXIS = V3(0, 1, 0), X_AXIS = V3(1, 0, 0), Z_AXIS = V3(0, 0, 1);
const Y_FLIP = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, Math.PI);
const _q = new THREE.Quaternion(), _v = V3(), _gv = V3(), _gd = V3(), _v2 = V3(), _v3 = V3(), _cp = V3(), _cr = V3(), _n = V3();

/* ================= state ================= */
const GU = { used: false }, MK = makeMineKey(), RM = {}; // the sandbox's behaviour drafts: Shift went to Use for this press; the one mines key; the rope each mouse button holds, a hand's side or 0
const OPS = []; // what the watch asked of your own battle (sandbox.js), sent with the next command
let armSent = null; // the pick last put in a command in this battle (arms.js armToSend)
let world = null, myPilot = 0; // (net, the room server connection, is lobby.js's)
const state = { mode: 'title', battle: 0, training: false, paused: false, online: false, side: 0, unlocked: Math.max(1, store.get('unlocked', 1)), attract: false, intro: null, outro: null, score: null, result: null };
// the view and input side of the pilot. The body itself lives in the sim
const FLICK_BUF = flickBuffer(); // the look's last movements: a flick as the blade is pressed is the swing's way
const GUARD_SIDE = { 1: [1, 0], '-1': [-1, 0] }; // the side a guard faces until he flicks: his sword's (mainHand)
const P = { guardAt: null, dip: 0, bodyQ: new THREE.Quaternion(), pitch: 0, tucked: false, selected: 'all', dragLook: false, lookAcc: 0, crawled: 0, levels: 0,
  charge: null, pendingFire: false, pendingPush: null, pendingOrders: [], pendingTakeover: false, crawlTick: 0,
  lineAim: null, lineAim2: null, markS: null, bladeHold: null, pendingGuard: false, pendingSlash: false, fireWas: false, pendingThrow: false, slashT: 0, missAt: 0, throwT: 0, pendingStow: false, pendingUse: false, pendingSlot: 0, pendingLast: false, pendingNade: false, pendingSoft: false, pendingLay: false, pendingDet: false, nadeBack: null, atCrate: false, armsAt: null, pendingLine: 0, lineSide: 0, lineOffT: -9, markT: 0, assist: newAimAssistState(), manualLook: 0 };
const FX = { run: 0, fovKick: 0, shake: 0, shakeSeed: 0, knock: 0, speed: 0, wind: 0, pull: 0, pulled: false, pauseUntil: 0, vmKickT: -1e9, vmPullT: -1e9 }; // pauseUntil: a hit-pause holds the camera still till then (performance.now); vmKickT, vmPullT: when your hands last kicked on a hit and pulled in for a rope // speed: degrees the view has widened with speed (a room with gravity); wind, pull: what the wind and a rope's hum are at this frame
const me = () => world && world.pilots[myPilot];
const mySoldier = () => { const p = me(); return p ? p.soldier : null; };
const ourArmy = () => (me() ? me().army : world.armies[0]);
const keys = new Set();
// playing without a mouse (nomouse.js, keylook.js): on, the look its keys turn, when a look key and the mouse were last used, whose hands the held keys were in (a change lets them all go), and what is known of the ropes and the sprint a press turned on
const KL = { on: false, K: makeKeyLook(), at: -1e9, mouseAt: -1e9, who: '' };
const jn = startJourney({ SET, store, isTouch, version: __APP_VERSION__ }); // anonymous play moments (journey.js); nothing while Settings' switch is off
const fitFov = (fov = SET.fov) => viewFov(fov, camera.aspect, isTouch);
if (isTouch) {
  input.touch = true;
  document.body.classList.add('touch');
  document.querySelector('#introcard .skip').textContent = say(WORDS.intro.skip, {}, 'touch');
}
// the headings and buttons whose words are in the table: index.html names the entry (data-w) and carries its words too, so
// the title reads right before this script has loaded (test/words.test.mjs holds the two together); this fills them in again, once, from the table.
// data-w0 is for an element with a child to keep: its words are the bare text in front (a span there would take the clicks of the line above)
{ const word = p => p.split('.').reduce((o, k) => o[k], WORDS); for (const e of document.querySelectorAll('[data-w]')) e.textContent = word(e.dataset.w); for (const e of document.querySelectorAll('[data-w0]')) { const t = e.firstChild; if (t && t.nodeType === 3) t.nodeValue = word(e.dataset.w0); else e.prepend(word(e.dataset.w0)); } }
settingWords();
const NAMES = {}; /* soldier id -> a name of his own, where people know each other: the page round the game fills it in (__holdthat.names) */ const label = s => s ? (NAMES[s.id] && String(NAMES[s.id]).replace(/[<>&"'`]/g, '').slice(0, 24)) || `${s.army.short} ${s.toon + 1}-${s.idx + 1}` : 'a wall';
const HC = makeHandCue(); // the hand and the guard, for the cue by the crosshair and the reaching hand (handcue.js)
const GH = makeGhost(); // the ghost (ghost.js): on while you are out of your body
const MB = makeMenuBack(scene); // the back of the menu, in a battle flown into from the title (menuback.js)
// the Bot Lab opened this page to put you into one of its soldiers (jumpin.js, in the test room's build only); null in the game itself
const LAB_ASKS = import.meta.env.VITE_TRY ? (() => { try { return (location.hash === '#jump' && window.parent !== window && window.parent.__labJump) || null; } catch { return null; } })() : null; let JUMP = null;
// time running backwards (timeback.js): tale is the story of a battle of your own from its first tick, B the past on screen, real the battle that waits, how: 'stop' or 'go' once you have chosen the second; wait: time stands until you do something
const PAST = { tale: null, B: null, real: null, how: null, wait: false, cfg: null }, makeOwn = cfg => { if (DUO && DUO.on) return createWorld(DUO.world(cfg)); /* (two on one machine: the left half's battle is the right one's too, whatever its own settings say) */ PAST.cfg = cfg; return createWorld(cfg); };
// Try it (livetry.js): on, whose body (id), back: the paused battle put by while its copy is played, null from the title. third: seen from behind; Settings' own Third person stays as it is. T: tend's own
const LT = { on: false, dock: false, arr: false, id: -1, back: null, third: true, still: false, over: false, T: {} };
const NOBODY = Object.freeze({}); // who `mine` is with no pilot: equal to no soldier, and to no missing one either

/* ================= battle lifecycle ================= */
// the staged battle (a scene of src/sim/scenes.js or beside/testroom/cases.js): scene, rec every command your seat was given since it began, feed the scene's own ops still to come; last the battle Restart builds again when it is none
const SBX = { scene: null, rec: null, feed: null, last: null, seat: false, kit: null }; // (kit: what he last chose to carry on the watch, as the op `kit` takes it: carried into every place of the Sandbox he opens after, while the page is open)
// the test room (beside/testroom/) and its frame log: only a build made for it has them (mise run try, the last lines here), so a released game measures nothing and records nothing
let TRY = null, FR = null;
// a moment of the test room opened with the pointer free: drawn, and its world on its tick until the press that starts it, which does nothing else (tryroom.js asks for it; in the game itself it is never on)
const WAIT = { on: false };
function waitFor(going) {
  WAIT.on = !startsAtOnce({ locked: !!document.pointerLockElement, going, free: isTouch || input.pad || P.dragLook }); acc = 0;
  if (WAIT.on && !isTouch && !input.pad) { $('lockhint').textContent = 'Click to play'; $('lockhint').hidden = false; }
}
// (the frames of the wait are no play: the report begins here)
function waitOver() {
  if (!WAIT.on) return; WAIT.on = false; acc = 0; if (FR) FR.clear();
  if (P.dragLook) $('lockhint').textContent = 'Drag to look · click to fire'; $('lockhint').hidden = state.mode !== 'play' || isTouch || input.pad || P.dragLook || !!document.pointerLockElement;
}
// the picture is the one from your own eyes: in play, and frozen under the pause and whatever is opened from it (Settings, Help). Your body is not drawn round them
const ownEyes = () => !GH.on && !TP.on && (state.mode === 'play' || state.mode === 'pause' || ((state.mode === 'settings' || state.mode === 'hudedit' || state.mode === 'touchedit') && settingsReturn === 'pause') || (state.mode === 'help' && helpReturn === 'pause') || (state.mode === 'tell' && tellFrom === 'pause'));
const currentDef = () => battleDef(state.training ? 'train' : state.battle);
// opts.online: { world, pilot } from the room server instead of a world of our own
// a room a battle may be asked for by name: a development room (the City, the sandbox) or one of the menus' own (the title's Hull button)
const roomOpt = m => Object.hasOwn(DEV_MAPS, m) || Object.hasOwn(MAPS, m);
// the player's colours on a world: its armies' own, and their men's cloth and visor, drawing only (nothing of the rules reads them)
const ARMY_OWN = { ours: 0x4f9fd8, theirs: 0xc8431f }; let WARD = cleanWardrobe(SET.wardrobe);
// ?suit=weirdo: every soldier as another figure, for this visit (tools/moves-film.cjs)
const WORN = new URLSearchParams(location.search).get('suit') || 'base';
function dressAll() {
  armyColors.clear();
  const side = myPilot != null && world.pilots && world.pilots[myPilot] ? mySide() : 0;
  for (const a of world.armies) { if (a.zombie || a.name === 'The Drift' || a.name === 'Targets') continue; const k = a.side === side ? 'ours' : 'theirs'; a.own ??= a.color; a.color = WARD[k].color ?? a.own;
    for (const s of a.soldiers) s.suit = suitFor(WARD, k, WORN); }
}
// the room, how it sounds, the gates and the colours as `world` has them: at the start of a battle, and when he goes from the city into a building and back (goThrough)
function dressRoom() {
  Audio.setRoom(world.map); clearFx(); armyColors.clear(); setRoom(world.map, world.training ? V3(6, 12, 30) : null); setBlade(world); setHurtLook(world.gravity > 0); document.body.classList.toggle('grav', world.gravity > 0); setStars(world.stars); setVents(world.vents);
  const def = currentDef(), side = mySide(); setSide(side);
  const foes = world.armies.filter(a => a.side !== side);
  setGateColor(1 - side, foes[0] ? foes[0].color : 0xc8431f); setGateColor(side, ourArmy().color); kneeMat.color.copy(suitColor(ourArmy())); vmSleeveMat.color.copy(suitColor(ourArmy()));
  setFlags(world, world.armies.slice(0, 2).map(a => a.color));
  placeCrates(scene, world, [0, 1].map(k => k === side ? ourArmy().color : foes[0] ? foes[0].color : 0xc8431f)); // (each side's crate in its own colour, as its gate)
  // endless: the Command Range, which no gate ends, so the HUD has no gate rule (style.css)
  document.body.classList.toggle('arena', !!world.arena); document.body.classList.toggle('endless', !!world.def.endless); document.body.classList.toggle('dojo', world.map === 'dojo'); document.body.classList.toggle('city', !!cityRoom(world.map)); document.body.classList.toggle('indoors', world.map === 'penthouse'); document.body.classList.toggle('pale', world.map === 'dojo' || !!cityRoom(world.map)); // the dojo is white: style.css gives the loose words of the HUD a backing there
  $('armyName').textContent = ourArmy().name;
  // the HUD's "ours" and "enemy" colours follow the armies this player is actually in and against
  const css = c => '#' + c.toString(16).padStart(6, '0'), hud = $('hud').style;
  if (state.online || world.arena || WARD.ours.color != null || WARD.theirs.color != null) { hud.setProperty('--ours', css(ourArmy().color)); hud.setProperty('--enemy', css(foes[0] ? foes[0].color : 0xc8431f)); } else { hud.removeProperty('--ours'); hud.removeProperty('--enemy'); }
  $('cratemark').style.setProperty('--ours', css(ourArmy().color)); // (the crate's marker is outside the HUD: it takes your side's colour here, as your crate does)
  return { def, foes };
}
function startBattle(n, opts = {}) {
  if (ALONE && !opts.attract && !(opts.world && opts.world.map === 'penthouse')) PT.began(); // (at home nobody is there to be talked to)
  if (LT.on) liveOff(); // (begun over somebody trying his keys, by a word said to the watch: he is given back first)
  if (state.mode === 'tell') closeTell(); // a battle begun over the form (the test room's keys): its microphone goes off with it
  lkStop(); // a replay of the last battle's last freeze gives its world back first
  if (PAST.B) { world = PAST.real; PAST.B = PAST.real = PAST.how = null; } PAST.wait = false; PAST.cfg = null; WAIT.on = false;
  if (world && (world.sandbox || world.own) && rootWorld(world) !== opts.world) sandboxReset(rootWorld(world)); // the numbers a sandbox's rule ops wrote go back before anything else is built
  if (!opts.world) { SBX.scene = null; SBX.rec = null; SBX.feed = null; } if (FR) FR.clear();
  if (!opts.attract && !opts.online && !opts.world) SBX.last = { n, opts }; // what Restart builds again: the same battle, the same settings
  OPS.length = 0;
  FX.speed = 0; FX.wind = FX.pull = 0; FX.pulled = false; // a battle never starts with the last one's speed in the view
  state.firstBattle = !!opts.firstBattle; document.body.classList.toggle('firstbattle', state.firstBattle || (n === 'train' && !!opts.first)); /* the first flight too: it teaches neither orders nor the roster */ GUIDE.star = null; // a new player's first battle: a plain objective, no orders panel or roster, a mark on the nearest enemy for a while
  state.first = n === 'train' && !!opts.first; // the first flight: five steps of the Launch Room, then the drill
  state.fm = state.first && !!opts.fm; // the first minute's draft (firstminute.js): three prompts in the same room
  state.practice = !!opts.practice; state.attract = !!opts.attract; state.training = n === 'train'; state.battle = state.training ? 0 : n; state.online = !!opts.online;
  state.result = null; state.paused = false; state.intro = null; state.outro = null; state.score = null; releaseTouch();
  state.watching = !!(opts.online && opts.online.watch); document.body.classList.toggle('watching', state.watching); $('watchbar').hidden = !state.watching; $('watchlist').hidden = true;
  armSent = null; OPS.length = 0; ghostOff(); state.late = false; MB.hide(); // (flyIn sets it again after: a battle flown into from the title)
  if (opts.online) { world = opts.online.world; myPilot = opts.online.pilot; }
  else {
    // an arena seats you on the side you picked; the drills always put you in Kestrel
    // opts.map names a development room (the dojo). No menu passes it: only the debug hook does, for the sandbox
    // opts.map names a development room, with a side's size, the arms and the ropes
    const robot = opts.robot === true || !!SET.robot && !state.attract && !opts.duo && !(DUO && DUO.on) && (!state.training || state.practice);
    if (opts.world) { world = opts.world; state.field = null; } else {
    state.field = isArena(n) && !state.attract && roomOpt(opts.map) ? { map: opts.map, ...(Number.isInteger(opts.team) ? { team: opts.team } : {}), ...(typeof opts.arms === 'string' ? { arms: opts.arms } : {}), ...(typeof opts.lines === 'boolean' ? { lines: opts.lines } : {}), ...(Number.isInteger(opts.diff) ? { diff: opts.diff } : {}) } : null; // what Play again builds the same room with
    if (isArena(n)) { state.side = opts.side ?? state.side ?? 0; world = makeOwn({ own: !state.attract, crouch: true, stance: true, freeHands: true, handgun: true, ...GAME_GUNS, roll: true, mind: GAME_MIND, ...(HANDS_TRY && !state.attract ? { hands: HANDS_TRY } : {}), battle: n, diff: Number.isInteger(opts.diff) ? opts.diff : SET.diff, seats: state.attract ? [] : [state.side], ...matchSetup(n), ...(roomOpt(opts.map) ? { map: opts.map } : {}), ...(Number.isInteger(opts.team) ? { team: opts.team } : {}), ...(typeof opts.arms === 'string' ? { arms: opts.arms } : {}), ...(typeof opts.lines === 'boolean' ? { lines: opts.lines } : {}), ...(opts.botRespawn != null ? { botRespawn: opts.botRespawn } : {}), ...(opts.grenades === true ? { grenades: true } : {}), ...(opts.mines === true ? { mines: true } : {}), ...(robot ? { robot: true } : {}), ...(opts.duo || {}) }); state.nades = opts.grenades === true; state.mines = opts.mines === true; } // (opts.botRespawn: Modes' Bodies stay; opts.diff: this battle's own bot level, not Settings'; opts.team: a side's size; opts.arms: what every suit carries; opts.lines: the ropes, whatever the menus say)
    else world = makeOwn({ own: !state.attract, crouch: true, stance: true, freeHands: true, handgun: true, ...GAME_GUNS, roll: true, mind: GAME_MIND, ...(HANDS_TRY && !state.attract ? { hands: HANDS_TRY } : {}), battle: n, diff: SET.diff, pilots: state.attract ? 0 : 1, ...matchSetup(n), ...(n === 'command' ? { map: commandRoom(chosenMap()) } : {}), ...(n === 'train' && !opts.practice ? { arms: DEFAULT_ARMS, lines: true, swing: false } : {}), ...(robot ? { robot: true } : {}), ...(opts.duo || {}) }); // the tutorial teaches the whole kit, whatever the menu has picked: it could not be finished without it
    }
    myPilot = DUO && DUO.on && !opts.attract ? DUO.seat : 0; if (myPilot && world.pilots[myPilot]) state.side = world.pilots[myPilot].soldier.army.side; if (net && !opts.attract) leaveOnline();
  }
  // the title's showreel is on only for a battle reelShow started: any other battle, the title's own for another room too, ends it and drops the clip being made ready
  REEL.on = !!opts.attract && !!opts.world && Number.isInteger(opts.reel); REEL.next = null; REEL.shot = null; if (REEL.on) { REEL.i = opts.reel; REEL.start = world.tick; REEL.rig.fresh = true; } else reelLensOff();
  PAST.tale = PAST.cfg && !state.online && !state.attract && !state.training && !world.gravity ? makeTale(PAST.cfg) : null; PAST.cfg = null;
  lkBegin(opts);
  if (!opts.world || opts.staged || !SBX.scene) dressAll(); const { def, foes } = dressRoom();
  faceRoom();
  P.pitch = 0; resetSurfaceView(UP.S); UP.C = newClimbWay(); resetWallView(VW); P.tucked = false; P.lookAcc = 0; P.crawled = 0; P.levels = 0; P.charge = null; P.assist = newAimAssistState(); P.manualLook = 0;
  P.pendingFire = false; P.pendingPush = null; P.pendingOrders.length = 0; P.pendingTakeover = false;
  P.drawT = null; P.bladeHold = null; P.scope = false; P.scopeK = 0; P.aimAt = null; P.aimK = 0; P.boltT = -1e9; $('scope').hidden = true; $('bolt').classList.remove('on'); P.pendingGuard = false; P.pendingSlash = P.pendingThrow = P.pendingSwap = false; P.slashT = P.throwT = 0; P.pendingStow = false; P.pendingUse = P.pendingLast = false; P.pendingSlot = 0; P.pendingNade = P.pendingSoft = false; P.pendingLay = P.pendingDet = false; P.nadeBack = null; P.atCrate = false; P.armsAt = null; P.pendingLine = 0; P.lineSide = 0; P.markT = 0; P.lineAim = P.lineAim2 = null; P.markS = null; $('cross').classList.remove('line');
  feed.innerHTML = ''; $('killfeed').innerHTML = ''; CALLOUTS.reset(); OUTS.reset(); DB.T = makeTally(); DB.done = null; hideCallout(); airOff();
  $('cEnemyName').textContent = foes.length > 1 ? 'Enemy' : foes[0].short; $('cOursName').textContent = ourArmy().short;
  renderToons(); updateOrdersUI(false);
  Audio.setUnderwater(false); Audio.carHum(0, 0, false);
  Music.setTheme(state.attract ? 'sphere' : themeFor(world));
  Audio.far(state.attract);
  if (state.attract) { jn.left(); state.mode = 'attract'; Music.setMode('title'); return; }
  if (state.watching) { if (!(opts.online && opts.online.resumed)) jn.left(); } else if (!(opts.online && opts.online.resumed) && !opts.again) jn.begin({ kind: n, room: state.online, humans: state.online && net && net.room ? net.room.players.filter(p => p.connected).length : 1 });
  const noCard = !!opts.noIntro || !!(opts.online && opts.online.resumed); // (a battle taken back after a dropped connection is not announced again)
  state.mode = 'intro'; state.intro = { t: 0, dur: noCard ? 0.01 : state.first ? FIRST_INTRO : state.training ? 2.4 : 3.4 }; // (noIntro: the drill the first flight ends in starts with no card)
  $('introEyebrow').textContent = state.training ? 'Training' : world.arena ? `${arenaEyebrow(def)} · ${ourArmy().name}${state.online ? ' · online' : ''}` : `${battleEyebrow(def)}${state.online ? ' · online' : ''}`; $('introName').textContent = def.name; $('introLine').textContent = gs(def.intro);
  $('introcard').hidden = noCard; $('hud').hidden = false; $('hud').classList.add('dim');
  for (const id of ['cross', 'strikecue', 'gatemark', 'gamemark', 'pingmark', 'gunmark', 'frozenbanner', 'prompt', 'lockhint', 'target', 'eta', 'whipchip']) $(id).hidden = true;
  $('mute').hidden = false;
  if (state.watching) { beginWatch(); return; }
  showOnly(null); Audio.whoosh(1); Music.setMode('battle'); Music.setTension(0.15);
  if (state.practice) practiceStart(); else if (state.training) tutorialStart(); else if (world.arena) setObjective(...arenaObjective()); else if (world.def.endless) setObjective(def.intro, def.tip); else if (state.firstBattle) setObjective(WORDS.first.objective({ colour: colourWord(foes[0].color) }), WORDS.first.objectiveLine); else setObjective('Freeze them or take the gate', 'Touch its four corners, then go through.');
  if (world.map !== 'cube' && !cityRoom(world.map)) log(`${foes.map(e => e.name).join(' and ')} in the room`, 'enemy');
  $('mapK').textContent = mapGates(world.map) ? WORDS.downs.mapGates : WORDS.downs.map; // the tactical map's line: no gate is up where there is none
}
// the small line over an army battle's name, on its card and its end screen: Armies for your own, Co-op and its number in a shared room; Versus keeps the rules' word
const battleEyebrow = def => typeof world.battle === 'number' ? (state.online ? WORDS.end.coop({ n: world.battle + 1 }) : WORDS.end.army) : def.eyebrow.split('·')[0].trim();
// and over a team fight's: the rules' line counts the sides as the rules size them, so here they are counted off the world, yours first
const arenaEyebrow = def => { if (world.arena !== 'tdm' && world.arena !== 'ctf') return def.eyebrow; const side = mySide(), n = s => world.soldiers.filter(x => (x.army.side === side) === s).length; return `${def.eyebrow.split('·')[0].trim()} · ${WORDS.end.against({ ours: n(true), theirs: n(false) })}`; };
// look into the room from your own gate wall (a Drifter looks out of its vent, off the wall it came out of)
// which room single player and new multiplayer rooms use: this browser's choice, or ?map= in the address
const chosenMap = () => Object.hasOwn(MAPS, SET.map) ? SET.map : DEFAULT_MAP;
// the match as set up on the menus: room, arms, and the size of each side. A battle of your own (n names it) has the sizes Modes shows: a team fight's two sides, four each until
// one is chosen, and any other battle the rules' own (setupscreen.js fightTeams). The multiplayer lobby's room (no n) sends the stored sizes as they are, a side left on Auto getting the battle's own
const MAGS = [0, 2, 3, 4], magsOf = (v, d = 3) => MAGS.includes(v) ? v : d;
// (magazines: the spares a suit is issued, one less than the Magazines row says; Endless, the tutorial and the room behind the menus ask for none)
// ?hands=a|b|c|d: this visit's own battles ask for that way of the hands rule (CRAWL), to try one before it is chosen; nothing offers it to players
const HANDS_TRY = ['a', 'b', 'c', 'd'].find(k => k === new URLSearchParams(location.search).get('hands')) || null;
const braceOn = () => on('brace'); // the brace draft (src/sim/brace.js): the watch's Experiments; a world of your own only, a room on a server never has it
// (the fire rate and the magazines: a battle he plays, not a lesson or the one behind the menu; and a room made in the lobby (no n), which has that battle behind it while it is made)
const picksGuns = n => n === undefined || n !== 'train' && !state.attract;
const matchSetup = n => ({ ...(fireRateOf(SET.fireRate) && picksGuns(n) ? { fireRate: SET.fireRate } : {}), ...(magsOf(SET.mags) && picksGuns(n) ? { ammo: magsOf(SET.mags) - 1 } : {}), ...(picksGuns(n) && SET.aimReach > 0 ? { aimAssist: { reach: SET.aimReach, hold: SET.aimHold } } : {}), map: chosenMap(), arms: Object.hasOwn(LOADOUTS, SET.arms) ? SET.arms : DEFAULT_ARMS, lines: ropesOf(SET.lines), team: n !== undefined ? fightTeams(n, state.side, SET.teams) : SET.teams[0] == null && SET.teams[1] == null ? undefined : SET.teams.slice(), ...(SET.swing ? { swing: true } : {}), ...(braceOn() ? { brace: true } : {}), ...(on('prone') ? { prone: true } : {}) }); // (the real swing, an experiment: asked for only when the setting is on)
// the real swing in this battle: the world's own (the setting alone, or the room's host online), or the development override
{ const m = new URLSearchParams(location.search).get('map'); if (Object.hasOwn(MAPS, m)) { SET.map = m; saveSettings(); } }
// your own sleeves and knees, in the suit the room's soldiers wear
const _suitC = new THREE.Color(), SUIT_SLATE = new THREE.Color(0x667a8e);
const suitColor = a => { _suitC.setHex(a.color); return world.round ? _suitC.lerp(SUIT_SLATE, 0.68) : _suitC; };
function faceRoom() {
  const s = mySoldier(); freshView(s); P.assist = newAimAssistState(); P.manualLook = 0;
  if (s && s.zombie) { quatFromUpFwdCam(P.bodyQ, s.up, V3(0, 0, 0).sub(s.pos).normalize()); return; }
  P.bodyQ.identity(); if (mySide() === 1) P.bodyQ.setFromAxisAngle(Y_AXIS, Math.PI);
}
// a new battle or a new life: the camera's shake, kick, sway, bob and bank from before are gone, and its idea of the last aim and speed is now's (else the first frame
// measures the turn from the old battle's aim and the view swings for its first half second). The caller turns the body (P.bodyQ) and sets the pitch to 0 after this: CAM.aq follows it in frame()
function freshView(s) {
  FX.shake = FX.fovKick = FX.knock = FX.run = 0; P.eyeY = P.eyeRoll = P.fell = 0; P.landT = 9; FX.pauseUntil = 0; FX.vmKickT = FX.vmPullT = -1e9; P.dip = 0;
  CAM.sway.set(0, 0, 0); CAM.swayV.set(0, 0, 0); CAM.bank.x = CAM.bank.v = 0; CAM.bob.x = CAM.bob.v = 0; CAM.phase = 0; if (s) CAM.pv.copy(s.vel); else CAM.pv.set(0, 0, 0); CAM.fresh = true;
  GRIP_CAM.with = null; GRIP_CAM.k = 0; HELD_VIEW.by = -1;
}
function beginPlay() {
  state.mode = 'play'; state.intro = null; focusGame(); releaseTouch();
  dlog('play', { battle: state.battle, training: state.training, diff: SET.diff, pointerLock: !!document.pointerLockElement, dragLook: P.dragLook });
  $('introcard').hidden = true; $('hud').classList.remove('dim'); $('cross').hidden = false; $('charge').hidden = false; $('gatemark').hidden = state.training || !!world.def.endless || (!!world.arena && world.arena !== 'ctf');
  if (isTouch) { $('touch').hidden = false; turnHint(true); } else $('lockhint').hidden = !!document.pointerLockElement || P.dragLook || input.pad;
  Audio.thud(0.6, 0); drawNow(); // (an intro that was skipped, or a battle with none: the draw is played over the first moment of play, and waits for nothing)
}
let turnT = null, turnShown = false; // (a battle opens with it once a visit, not every time; put away by a tap, it stays away for good)
let flipOnMenu = false;
function turnHint(opening) { if (store.get('turnOff', false) || (opening && turnShown)) return; if (innerHeight > innerWidth) turnShown = true; const h = $('turnhint'); h.hidden = !(innerHeight > innerWidth); h.style.opacity = 1; clearTimeout(turnT); turnT = setTimeout(() => { h.style.opacity = 0; turnT = setTimeout(() => { h.hidden = true; }, 700); }, 6000); }
$('turnhint').addEventListener('click', () => { store.set('turnOff', true); clearTimeout(turnT); $('turnhint').hidden = true; }); // a small banner at the top: a tap puts it away
function endBattle(how, byId) {
  if (LT.on) { LT.over = true; return; } // (the battle somebody tries his keys in: the next one, liveFrame)
  if (state.mode !== 'play') return; if (JUMP) JUMP.over(world);
  const who = byId >= 0 ? world.soldiers[byId] : null, result = outcome(world, mySide());
  state.result = { result, how, who }; if (!state.watching) jn.finish(result === 'win' ? 'won' : result === 'draw' ? 'draw' : 'lost');
  dlog('end', { result, how, time: +world.time.toFixed(1), hash: stateHash(world), online: state.online });
  const campaign = !JUMP && !DUO && !state.late && !state.training && !state.online && typeof state.battle === 'number'; // (a battle out of the Bot Lab is nobody's record, nor one flown into from the title: Restart gives it fresh, and that one counts)
  if (campaign && result === 'win' && state.battle + 1 < BATTLES.length) { state.unlocked = Math.max(state.unlocked, state.battle + 2); store.set('unlocked', state.unlocked); }
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
  releaseTouch();
  state.score = state.watching ? null : world.arena ? arenaScore(result, how) : computeScore(result, how);
  if (campaign) saveStanding(state.battle, state.score, result, how);
  if (world.arena && !state.online && !JUMP && !DUO) saveArenaStanding(gravOn() ? `${state.battle}:${world.map}:nogiants` : state.battle, state.score, result); // a fight in a room with gravity keeps its own best, apart from the weightless arena's (the key's end is from when a room could hold giants: another would lose the bests kept)
  if (state.watching) Music.setMode('end'); else { Music.sting(result === 'win'); Music.setMode(result === 'win' ? 'end' : 'low'); } // 'title' is the title alone: it has the far-away battle in it
  state.mode = 'outro'; state.outro = { t: 0, dur: 2.2, focus: (who || mySoldier() || world.soldiers[V.id] || world.soldiers[0]).pos.clone() };
  $('hud').classList.add('dim'); $('charge').classList.remove('on');
  for (const id of ['cross', 'strikecue', 'gatemark', 'gamemark', 'pingmark', 'gunmark', 'enemymark', 'touch', 'lockhint', 'prompt', 'target', 'eta', 'charge', 'turnhint', 'whipchip', 'watchbar', 'watchlist']) $(id).hidden = true;
  showPreview(null);
  lkEnd(); // the last freeze again, in place of the slow turn round the battle, where there is one to show
}
const RANKS = [['S', 10000], ['A', 8000], ['B', 6000], ['C', 4000], ['D', 0]];
// arena scoring: what you did with your hands as much as the gun
function arenaScore(result, how) {
  const st = me().stats, acc = st.shots ? st.hits / st.shots : 0, side = mySide(), [a, b] = [world.score[side], world.score[1 - side]], sv = world.sv;
  let score = result === 'win' ? 5000 : result === 'draw' ? 2500 : 1000;
  score += st.kills * 220 + st.cuts * 180 + st.bladeHits * 400 + st.captures * 1500 + st.returns * 300 + st.revives * 450 + st.drifters * 90 + st.carried * 150 + Math.round(acc * 1200);
  if (sv) score += sv.wave * 700;
  else score += Math.max(0, a - b) * 120;
  { const lv = SET.diff; if (lv === 2) score = Math.round(score * 1.25); if (lv === 0) score = Math.round(score * 0.8); }
  const medals = [
    ['Sword work', st.cuts >= 3], ['Thrown true', st.bladeHits >= 1], ['Body shield', st.carried >= 1], ['Sharpshooter', st.shots >= 10 && acc >= 0.35],
    sv ? ['Field medic', st.revives >= 1] : ['Flag runner', st.captures >= 1], sv ? ['Wave five', sv.wave >= 5] : ['Rout', result === 'win' && a >= 2 * Math.max(1, b)],
    sv ? ['Exterminator', st.drifters >= 15] : ['Ten freezes', st.kills >= 10], ['Clean win', result === 'win'],
  ];
  const rank = RANKS.find(([, min]) => score >= min)[0];
  const foes = world.soldiers.filter(s => s.army.side !== side && !s.dormant), ours = ourArmy().soldiers;
  return { score, rank, medals, enemyFrozen: st.kills, enemyTotal: foes.length, oursOut: ours.filter(s => !isActive(s)).length, acc };
}
function saveArenaStanding(mode, sc, result, key = 'arenaStandings') {
  const all = store.get(key, {}); const prev = all[mode];
  const entry = { score: sc.score, rank: sc.rank, result, wave: world.sv ? world.sv.wave : null, side: mySide() };
  if (!prev || entry.score > prev.score) { all[mode] = entry; store.set(key, all); }
}
function computeScore(result, how) {
  const st = me().stats, foes = world.soldiers.filter(s => s.army.side !== mySide()), ours = ourArmy().soldiers;
  const enemyFrozen = foes.filter(s => !isActive(s)).length, oursOut = ours.filter(s => !isActive(s)).length;
  const acc = st.shots ? st.hits / st.shots : 0, t = world.time;
  let score = result === 'win' ? 5000 : result === 'draw' ? 2500 : 1000;
  score += Math.max(0, Math.round(3000 - t * 5));
  score += (ours.length - oursOut) * 60 + enemyFrozen * 25 + Math.round(acc * 1000) + st.kills * 40;
  if (how === 'gate') score += 2500;
  if (SET.diff === 2) score = Math.round(score * 1.25); if (SET.diff === 0) score = Math.round(score * 0.8);
  const medals = [
    ['Gate rule', how === 'gate'], ['Clean sweep', how === 'freeze' && result === 'win'], ['Under three minutes', result === 'win' && t < 180],
    ['Fewer than ten frozen', result === 'win' && oursOut < 10], ['Sharpshooter', st.shots >= 10 && acc >= 0.4],
    ['Commander', st.orders >= 4], ['One suit', result === 'win' && st.takeovers === 0],
  ];
  const rank = RANKS.find(([, min]) => score >= min)[0];
  return { score, rank, medals, enemyFrozen, enemyTotal: foes.length, oursOut, acc };
}
const botsWord = () => WORDS.set.levels[SET.diff] ?? WORDS.set.levels[1]; // the bots' skill: Easy, Even, Hard (SET.diff 0, 1, 2 as before)
function showEnd() {
  endUp = performance.now();
  if (JUMP) { JUMP.leave(world); return; }
  if (state.watching) return showWatchEnd();
  const { result, how, who } = state.result; const sc = state.score; const st = me().stats; const called = world.called;
  const side = mySide(), score = c => `${c[side]} ${ourArmy().short} to ${c[1 - side]} enemy`;
  const HOW = {
    gate: result !== 'win' ? `${who ? who.army.short + ' ' + (who.toon + 1) + '-' + (who.idx + 1) : 'The enemy'} took your gate.`
      : who && who.pilot === myPilot ? 'You took their gate yourself.' : `${who ? 'Squad ' + (who.toon + 1) : 'Your side'} took their gate.`,
    freeze: result === 'win' ? 'Every enemy is frozen.' : result === 'draw' ? 'Every soldier on both sides is frozen.' : 'Your whole army is frozen.',
    called: result === 'draw' ? `Time. A draw, ${called ? score(called) : ''}.`
      : `Time. ${result === 'win' ? 'Won' : 'Lost'}, ${called ? score(called) : 'on time'}.`,
    training: 'Training done. Now try it in a battle.',
  };
  const def = currentDef();
  if (world.arena) return showArenaEnd(result, how, who);
  $('endEyebrow').textContent = state.training ? 'Training · result' : `${battleEyebrow(def)} · ${def.name} · ${state.online ? 'online' : botsWord()}`;
  const v = $('verdict'); v.textContent = result === 'win' ? (how === 'gate' ? 'Gate' : how === 'training' ? 'Cleared' : 'Victory') : result === 'draw' ? 'Draw' : how === 'gate' ? 'Gate lost' : 'Frozen'; v.className = 'verdict ' + result;
  $('endHow').textContent = HOW[how];
  $('end').querySelector('.rankline').hidden = state.training;
  $('rankBadge').textContent = sc.rank; $('rankBadge').className = 'rankbadge' + (sc.rank === 'C' || sc.rank === 'D' ? ' low' : '');
  $('scoreV').innerHTML = `${sc.score.toLocaleString()}<small>score</small>`;
  $('medals').innerHTML = sc.medals.filter(([, on]) => on).map(([n]) => `<span class="medal">${n}</span>`).join('');
  const rows = [[fmtTime(world.time), 'Battle time'], [`${sc.enemyFrozen}/${sc.enemyTotal}`, 'Enemy frozen'], [`${sc.oursOut}/${ourArmy().soldiers.length}`, `${ourArmy().short} frozen`], [`${st.kills}`, 'Your full freezes'],
    [`${Math.round(sc.acc * 100)}%`, `Accuracy · ${st.shots} shots`], [`${st.parts.legs}/${st.parts.arms}/${st.parts.torso}/${st.parts.head}`, 'Hits legs/arms/torso/head'], [`${st.absorbed}`, 'Shots absorbed by shields'],
    [`${st.orders}`, 'Orders given'], [`${st.pushes}`, `Pushes · best ${st.maxPush.toFixed(0)} m/s`], [`${st.takeovers}`, 'Bodies taken over']];
  $('endStats').innerHTML = rows.map(([v, k]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('');
  $('nextBtn').hidden = state.online || !state.training; // after the training, on to Modes; an army battle has nothing it leads on to
  $('nextBtn').textContent = WORDS.end.modes;
  $('retryBtn').textContent = state.online ? WORDS.end.toRoom : WORDS.end.again;
  endMain(result);
  $('hud').hidden = true; $('frozenbanner').hidden = true;
  endDebrief(); gravText($('end')); state.mode = 'end'; showOnly('end');
}
// a loss or a draw with nothing to go on to: Play again is the main button, filled and pinned where a win's Next is. A win keeps what it had
let endUp = 0; // when the end screen came up
function endMain(result) { $('retryBtn').classList.toggle('ghost', result === 'win' || !$('nextBtn').hidden); }
function showArenaEnd(result, how, who) {
  const def = currentDef(), sc = state.score, st = me().stats, side = mySide(), sv = world.sv, [a, b] = [world.score[side], world.score[1 - side]];
  const drift = sv && side === 1;
  $('endEyebrow').textContent = `${arenaEyebrow(def)} · ${def.name} · ${ourArmy().name} · ${state.online ? 'online' : botsWord()}`;
  const v = $('verdict');
  v.textContent = sv ? ((result === 'win') === !drift ? 'Survived' : 'Overrun') : result === 'win' ? (how === 'capture' ? 'Captured' : 'Victory') : result === 'draw' ? 'Draw' : 'Defeated';
  if (drift) v.textContent = result === 'win' ? 'Overrun' : 'Repelled';
  v.className = 'verdict ' + result;
  const HOW = {
    score: Math.min(a, b) >= def.scoreTo ? `Both sides reached ${def.scoreTo} in the same moment: ${a} to ${b}, and the lead was ${result === 'win' ? 'yours' : 'theirs'}.` : `${result === 'win' ? 'You' : 'They'} reached ${def.scoreTo} first: ${a} to ${b}.`, // the score is counted twice a second, so both can be there at one count: the side ahead has it
    capture: `${result === 'win' ? 'Your side' : 'They'} brought the flag home ${def.scoreTo} times: ${a} to ${b}.`,
    jail: result === 'win' ? 'The police took the last of them to jail.' : 'The police took the last of yours to jail.',
    time: `Time. ${a} to ${b}${result === 'draw' ? ': nobody led.' : result === 'win' ? ', and the lead was yours.' : ', and the lead was theirs.'}`,
    survived: drift ? `They held out through ${sv && sv.waves} waves. The Drift goes back into the vents, for now.` : `Ten waves. The vents have gone quiet. ${sv && sv.kills} Drifters shattered.`,
    overrun: drift ? `Every survivor frozen in wave ${sv && sv.wave}. The room belongs to the Drift.` : `Every survivor frozen in wave ${sv && sv.wave}. ${sv && sv.kills} Drifters shattered before the end.`,
  };
  $('endHow').textContent = HOW[how] || '';
  $('end').querySelector('.rankline').hidden = false;
  $('rankBadge').textContent = sc.rank; $('rankBadge').className = 'rankbadge' + (sc.rank === 'C' || sc.rank === 'D' ? ' low' : '');
  $('scoreV').innerHTML = `${sc.score.toLocaleString()}<small>score</small>`;
  $('medals').innerHTML = sc.medals.filter(([, on]) => on).map(([n]) => `<span class="medal">${n}</span>`).join('');
  const rows = [[fmtTime(world.time), 'Battle time'], sv ? [`${sv.wave}`, 'Wave reached'] : [`${a}–${b}`, def.arena === 'ctf' ? 'Captures' : 'Freezes'], [`${st.kills}`, 'Your freezes'],
    [`${Math.round(sc.acc * 100)}%`, `Accuracy · ${st.shots} shots`], [`${st.cuts}`, 'Sword cuts landed'], [`${st.bladeHits}/${st.throws}`, 'Thrown swords hit'],
    sv ? (drift ? [`${st.kills}`, 'Survivors frozen'] : [`${st.revives}`, 'Teammates thawed']) : [`${st.captures}/${st.returns}`, 'Flags captured/returned'],
    [`${st.carried}`, 'Bodies carried'], [`${st.pushes}`, `Pushes · best ${st.maxPush.toFixed(0)} m/s`], [`${st.parts.legs}/${st.parts.arms}/${st.parts.torso}/${st.parts.head}`, 'Hits legs/arms/torso/head']];
  $('endStats').innerHTML = rows.map(([v, k]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('');
  $('nextBtn').hidden = true;
  $('retryBtn').textContent = state.online ? WORDS.end.toRoom : WORDS.end.againArena;
  endMain(result);
  $('hud').hidden = true; $('frozenbanner').hidden = true;
  endDebrief(); gravText($('end')); state.mode = 'end'; showOnly('end');
}
// a watcher's end screen: who won and how it stood, and nothing about a pilot
function showWatchEnd() {
  const { how, who } = state.result, def = currentDef(), won = world.result ? world.result.winner : -1, sv = world.sv, name = i => world.arena ? sideNames(world.battle)[i] : world.armies.find(a => a.side === i).short, other = 1 - won;
  $('endEyebrow').textContent = `${battleEyebrow(def)} · ${def.name} · watched`;
  const v = $('verdict'); v.textContent = won < 0 ? 'Draw' : `${name(won)} won`; v.className = 'verdict ' + (won < 0 ? 'draw' : 'win');
  $('endHow').textContent = won < 0 && how === 'error' ? 'The room hit an error and closed.' : { gate: `${who ? label(who) : 'A soldier'} went through the gate of ${name(other)} with four helmets on its corners.`, freeze: won < 0 ? 'Every soldier on both sides is frozen.' : `Every soldier of ${name(other)} is frozen or disabled.`, called: 'The teachers called it.', jail: `The police took the last of ${name(other)} to jail.`, score: `First to ${def.scoreTo}.`, capture: `The flag came home ${def.scoreTo} times.`, time: 'Time.', survived: 'The survivors held out through every wave.', overrun: `Every survivor frozen in wave ${world.sv && world.sv.wave}.` }[how] || '';
  $('end').querySelector('.rankline').hidden = true; $('medals').innerHTML = '';
  $('endStats').innerHTML = [[fmtTime(world.time), 'Battle time'], ...(sv ? [[sv.wave, 'Wave reached'], [sv.kills, 'Drifters shattered']] : world.arena ? [[world.score[0], name(0)], [world.score[1], name(1)]] : [[countActive(world, 0), `${name(0)} still in it`], [countActive(world, 1), `${name(1)} still in it`]])].map(([v, k]) => `<div class="stat"><div class="v">${esc(v)}</div><div class="k">${esc(k)}</div></div>`).join('');
  $('nextBtn').hidden = true; $('retryBtn').textContent = WORDS.end.toMp;
  endMain('win');
  $('hud').hidden = true; $('frozenbanner').hidden = true;
  endDebrief(); gravText($('end')); state.mode = 'end'; showOnly('end');
}
/* The debrief under the verdict (debrief.js): this battle's few numbers against the player's usual in battles of the same kind, when it went (a line of the battle with each of his
   freezes above it and each time he was out below it), and a short read of what went well and what to work on. The battles are kept on this device, the last few of each kind, and
   nothing is sent anywhere. A watcher, the training and a battle of the test room's are not kept (the test room's is still shown, against the player's own usual) */
const DB = { T: makeTally(), done: null };
// what a battle is compared with: the same mode in the same kind of room (gravity or none), alone or online, and in a team fight the same number a side
const debriefKind = () => [world.arena ? String(world.battle) : 'army', gravOn() ? world.map : 'float', state.online ? 'online' : 'bots', world.arena === 'tdm' || world.arena === 'ctf' ? (Array.isArray(world.team) ? world.team : world.team ? [world.team, world.team] : []).join('v') /* (a staged battle's team is one size for both sides) */ : ''].filter(Boolean).join(':');
function endDebrief() {
  const box = $('debrief'), s = mySoldier(); box.hidden = state.watching || state.training || !me(); if (box.hidden) return;
  if (!DB.done) {
    const kept = store.get('debriefs', {}), all = kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {}, kind = debriefKind(), past = !DUO && Array.isArray(all[kind]) ? all[kind].filter(p => p && typeof p === 'object') : [], r = state.result && state.result.result;
    const now = summarize(DB.T, ['me'], world.time, r === 'win' || r === 'draw' ? r : 'loss');
    if (!world.sandbox && !DUO) { all[kind] = remember(past, now); store.set('debriefs', all); }
    DB.done = { now, st: standing(past), n: past.length, grav: gravOn(), blade: !!s && (kitOf(s, world).includes('blade') || s.hand === 'blade' || !!s.blade), gun: !s || kitOf(s, world).some(k => k !== 'blade') };
  }
  const { now, st, n, grav, blade, gun } = DB.done, D = WORDS.debrief, name = id => (grav && D['grav' + id[0].toUpperCase() + id.slice(1)]) || D[id], num = (id, v) => id === 'acc' ? `${Math.round(v * 100)}%` : id === 'outs' || id === 'kills' ? (Math.round(v * 10) / 10).toString() : String(Math.round(v * 10) / 10);
  const tl = debriefTiles(now, st, { blade }); $('dbTiles').style.setProperty('--n', tl.length);
  $('dbTiles').innerHTML = tl.map(t => {
    const d = t.usual == null || t.now == null ? null : t.now - t.usual, small = t.id === 'acc' ? 0.03 : 0.5, tone = d == null || Math.abs(d) < small ? '' : (d > 0) === (t.better === 'up') ? ' good' : ' bad', best = st.n && st.best[t.id] != null && t.now != null && t.now > st.best[t.id] && t.better === 'up' && t.now > 0;
    const under = best ? D.best : t.usual == null ? (st.n ? '' : D.first) : D.usual({ v: num(t.id, t.usual) });
    return `<div class="db-tile${tone}${best ? ' best' : ''}"><b>${esc(t.value)}</b><span>${esc(name(t.id))}</span><i>${d != null && tone ? (d > 0 ? '▲ ' : '▼ ') : ''}${esc(under)}</i></div>`; }).join('');
  // the line of the battle: a mark a freeze of his above it, a mark a time he was out below it, at its time
  const T = Math.max(1, now.time), at = t => `${Math.max(0, Math.min(100, t / T * 100)).toFixed(2)}%`, W = WORDS.replay.with;
  $('dbTime').innerHTML = `<span class="db-t0">${fmtTime(0)}</span><div class="db-bar">${now.killAt.map((t, i) => `<i class="k" style="left:${at(t)}" title="${esc(D.killMark({ t: fmtTime(t), weapon: W[(now.killBy || [])[i]] || '' }))}"></i>`).join('')}${now.outAt.map((t, i) => `<i class="o" style="left:${at(t)}" title="${esc(D.outMark({ t: fmtTime(t), weapon: W[now.outBy[i]] || '' }))}"></i>`).join('')}</div><span class="db-t1">${fmtTime(now.time)}</span>`;
  $('dbTime').hidden = !now.killAt.length && !now.outAt.length;
  $('dbRead').innerHTML = insights(now, st, { blade, gun, grav }).map(l => `<li class="${l.tone}">${esc(l.text)}</li>`).join('');
  $('dbKept').textContent = (DUO ? '' : D.kept({ n }));
}
// an army battle's best is still kept (and a battle won still says this player has flown: firstflight.js), though no screen shows it since the drills became one mode
function saveStanding(b, sc, result, how) {
  const all = store.get('standings', {}); const prev = all[b];
  const entry = { score: sc.score, rank: sc.rank, time: Math.round(world.time), how, result, diff: SET.diff, medals: sc.medals.filter(m => m[1]).map(m => m[0]) };
  if (!prev || entry.score > prev.score) all[b] = entry; all.runs = (all.runs || 0) + 1; store.set('standings', all);
}

/* ================= training script ================= */
const tutorial = { step: -1, steps: [], done: false, t: 0, first: false, ready: 0, held: false };
/* what the first flight and a new player's first battle point at, with the enemy's mark made large: the one star to aim at (chosen when its step begins),
   the nearest live ball, the nearest enemy for the battle's first seconds. [where, word, class] or null */
const GUIDE = { star: null };
function guideTarget(s) {
  const near = () => { let best = null, bd = Infinity; for (const m of world.soldiers) { if (m.army.side === s.army.side || m.dormant || !isActive(m)) continue; const d = m.pos.distanceTo(s.pos); if (d < bd) { bd = d; best = m; } } return best; };
  if (state.firstBattle) { const m = world.time < FIRST_MARK ? near() : null; return m ? [m.pos, WORDS.first.marks.enemy, 'foe'] : null; }
  if (!state.first || tutorial.done) return null; const st = tutorial.steps[tutorial.step]; if (!st) return null;
  if (st.id === 'catch') { const c = guideStar(world.stars, s.pos, V3(0, 0, -1).applyQuaternion(camera.quaternion)); if (!GUIDE.star || (c && c !== GUIDE.star && c.c.distanceTo(s.pos) < 0.6 * GUIDE.star.c.distanceTo(s.pos))) GUIDE.star = c; return GUIDE.star ? [GUIDE.star.c, WORDS.first.marks.star, 'star'] : null; }
  if (st.id === 'balls') { const m = near(); return m ? [m.pos, WORDS.first.marks.ball, 'foe'] : null; }
  return null;
}
function setObjective(t, s, done = false) { $('objT').textContent = gs(t); $('objS').textContent = gs(s); $('objective').classList.toggle('done', done); }
/* the prompt: a step's title and its one line, white on dark glass at the bottom of the view, never over the crosshair. o.pips: [done, of] as dots (the first flight);
   o.count: the same as "7/21" (the full training); o.ctl: its controls, [id, words] each: a button on a phone, a named key or pad button otherwise */
function showPrompt(t, s, o = {}) {
  const p = $('prompt'); if (!t) { p.hidden = true; return; } p.hidden = false; p.classList.toggle('first', !!o.pips);
  $('promptT').textContent = gs(t) + (o.count ? ` · ${o.count[0]}/${o.count[1]}` : ''); $('promptS').innerHTML = gs(s || '');
  $('promptPips').innerHTML = o.pips ? Array.from({ length: o.pips[1] }, (_, i) => `<i class="${i < o.pips[0] ? 'on' : i === o.pips[0] ? 'now' : ''}"></i>`).join('') : ''; $('promptPips').hidden = !o.pips;
  $('promptCtl').innerHTML = (o.ctl || []).map(([id, w]) => `<button id="${id}">${say(w, {}, isTouch && !input.pad ? 'touch' : undefined)}</button>`).join(''); $('promptCtl').hidden = !(o.ctl && o.ctl.length);
}
// the step on show, drawn again (a new step, or the device in hand changed)
function tutorialShow() {
  const st = tutorial.steps[tutorial.step], n = tutorial.steps.length; if (!st) return;
  if (state.fm) { const w = WORDS.firstMinute.steps[st.id]; showPrompt(w.t, say(w.s), { pips: [tutorial.step, n], ctl: [['promptSkip', WORDS.first.skip]] }); return; }
  if (tutorial.first) showPrompt(st.t, st.s, { pips: [tutorial.step, n], ctl: [['promptSkip', WORDS.first.skip]] });
  else showPrompt(st.t, st.s, { count: [tutorial.step + 1, n], ctl: [...(tutorial.step > 0 ? [['promptBack', WORDS.tutorial.backStep]] : []), ['promptSkip', WORDS.tutorial.skipStep]] });
}
// Set down has a step only where its key is on (a setting), as it stood when the tutorial began: the list does not change length under a step
function tutorialStart() { tutorial.step = -1; tutorial.done = false; tutorial.t = 0; tutorial.ready = 0; tutorial.held = false; tutorial.first = !!state.first; tutorial.steps = tutorialSteps(); if (state.fm) { tutorial.step = FM.step; setObjective(WORDS.first.name, ''); tutorialShow(); return; } tutorialNext(); }
// rebuilt when the last device used changes, so its words follow your hands
function tutorialSteps() {
  if (state.fm) return FM_STEPS.map(id => ({ id })); // (the first minute's own machine knows when a prompt is done)
  const st = () => me().stats, s = () => mySoldier(), a = { min: SWING.min, whipMin: WHIP.min, whipWindow: WHIP.window, round: world.round, auto: !!SET.autoCatch };
  // the words of each step are in words.js; here is how the game knows it was done
  const step = (id, check, start) => ({ id, t: WORDS.tutorial.steps[id].t, s: say(WORDS.tutorial.steps[id].s, a), check, start });
  const every = [
    step('look', () => P.lookAcc > 300),
    step('push', () => st().pushes >= 1),
    step('catch', () => s().contact && s().contact.kind === 'star' && s().grab),
    step('crawl', () => P.crawled > 4),
    step('longPush', () => st().maxPush > PUSH_MAX - 0.6),
    step('trim', () => st().trimmed > 1 || !SET.trim),
    step('kick', () => st().kicks >= 1),
    step('swing', () => st().swings >= 1),
    step('rope', () => st().lines >= 1),
    step('ropes', () => s().line && s().line2),
    step('whip', () => st().whips >= 1),
    step('balls', () => st().kills >= 5),
    step('kickBall', () => st().kicks > P.tutKicks, () => { P.tutKicks = st().kicks; }),
    step('shield', () => st().carried >= 1),
    step('tuck', () => P.tucked),
    step('level', () => P.levels >= 1),
    step('blade', () => st().draws >= 1),
    step('guard', () => s().guard),
    step('cutRope', () => st().ropeCuts >= 1),
    step('hands', () => handsFree(s())),
    step('order', () => st().orders >= 1),
    step('gate', () => s().pos.z < GATE_Z[1] - 0.5 && overGate(s().pos.x, s().pos.y), () => { $('gatemark').hidden = false; }),
  ];
  if (!tutorial.first) return every;
  // the first flight: five of them, by the same checks, with its own short words; one ball lit is enough there, and so are a few shots: a far moving ball is hard to hit, and the step teaches the trigger
  // the gate there is reached, not threaded: its mouth, or anywhere within FIRST_GATE_R of its middle
  const mine = { balls: () => me().stats.kills >= FIRST_BALLS || me().stats.shots >= FIRST_SHOTS, gate: () => s().pos.distanceTo(ENEMY_GATE) < FIRST_GATE_R || (s().pos.z < GATE_Z[1] - 0.5 && overGate(s().pos.x, s().pos.y)) };
  return FIRST_STEPS.map(id => { const st = every.find(e => e.id === id), w = WORDS.first.steps[id]; return { ...st, t: w.t, s: say(w.s, a), ...(mine[id] ? { check: mine[id] } : {}) }; });
}
// free practice: the same room and the same balls, with nothing to finish. Your lit count is the objective
function practiceStart() { tutorial.step = -1; tutorial.done = true; tutorial.first = false; tutorial.ready = 0; tutorial.steps = []; showPrompt(null); $('gatemark').hidden = true; setObjective(WORDS.tutorial.practice, say(WORDS.tutorial.practiceStart)); }
function tutorialNext() {
  tutorial.step++; tutorial.t = 0; tutorial.held = false;
  if (tutorial.step >= tutorial.steps.length) {
    tutorial.done = true;
    // the first flight ends in the fight Play starts: one line for a moment, then the battle, with no title and no briefing between
    if (tutorial.first) { tutorial.ready = FIRST_READY; showPrompt(WORDS.first.ready, WORDS.first.readyLine, { pips: [tutorial.steps.length, tutorial.steps.length] }); setObjective(WORDS.first.ready, '', true); return; }
    showPrompt(null); setObjective(WORDS.tutorial.cleared, '', true); finishTraining(world); return; }
  const st = tutorial.steps[tutorial.step]; if (st.start) st.start();
  setObjective(`${tutorial.step + 1}/${tutorial.steps.length} · ${st.t}`, ''); tutorialShow();
}
// has this player flown before? The flag, or what only the weightless game's own battles leave behind (firstflight.js)
const flownNow = () => hasFlown({ flown: store.get('flown', false), standings: store.get('standings', {}), arenaStandings: store.get('arenaStandings', {}), unlocked: store.get('unlocked', 1) });
// the first flight is over, finished or skipped: it is never Play's again, and the fight Play starts (the Hull, for somebody who has set nothing up) begins at once
function firstDone(skipped) { store.set('flown', true); tutorial.ready = 0; tutorial.first = false; showPrompt(null); if (state.fm) { jn.tutorial(skipped ? 'skip' : 'finish'); FM = null; startBattle(FM_MATCH.battle, { ...FM_MATCH.opts, map: DEFAULT_MAP, noIntro: true, firstBattle: true }); lockMouse(); return; } const p = startPlan(MSEL, SET.bodies, SET.nades, SET.mines); startBattle(p.battle, { ...p.opts, noIntro: true, firstBattle: true }); lockMouse(); }
// Skip: the whole first flight, or one step of the full training. Back a step: the full training's last step again, which then waits to be skipped (what it asks for is already done)
function tutorialSkip() { if (state.mode !== 'play' || !state.training || state.practice) return; Audio.click(); if (tutorial.first) { if (FM) FM.skip(); firstDone(true); return; } if (!tutorial.done) tutorialNext(); }
function tutorialBack() { if (state.mode !== 'play' || !state.training || tutorial.first || tutorial.done || tutorial.step < 1) return; Audio.click(); tutorial.step -= 2; tutorialNext(); tutorial.held = true; }
$('promptCtl').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'promptSkip') tutorialSkip(); else if (b.id === 'promptBack') tutorialBack(); });
// the first minute (firstminute.js): an experiment, off unless the watch's Experiments turns it on. A new player (no saved play, or the switch just turned on) lands in the Launch Room with no menu in between
let FM = null; const _fmN = V3();
const fmDue = () => on('firstMinute') && (!flownNow() || store.get('fmPending', false));
function firstMinuteBegin() { FM = createFirstMinute(); store.set('fmPending', false); if (!store.get('netName', '')) store.set('netName', rookieName(Math.random)); startBattle('train', { first: true, fm: true, noIntro: true }); lockMouse(); }
// each tick: what the body did, to the machine; what it answers, done here: the next prompt, the last (then the match), or the way back to the wall (the room started again, the prompt kept)
function firstMinuteTick(dt) {
  const s = mySoldier(); if (!s || !isActive(s)) return; bind(world);
  const held = !!(s.contact && s.contact.kind === 'star' && s.grab);
  for (const e of FM.tick({ dt, pushes: me().stats.pushes, speed: s.vel.length(), touching: !!s.contact, held, gap: s.contact ? 0 : nearestSurface(s.pos, _fmN, R).d - R })) {
    if (e.type === 'advance') { Audio.chime(2); GUIDE.star = null; tutorial.step = e.step; tutorialShow(); }
    else if (e.type === 'ready') { Audio.chime(2); tutorial.done = true; tutorial.ready = FIRST_READY; showPrompt(WORDS.first.ready, WORDS.first.readyLine, { pips: [FM_STEPS.length, FM_STEPS.length] }); }
    else if (e.type === 'return') { FM.restarted(); startBattle('train', { first: true, fm: true, noIntro: true, again: true }); log(WORDS.firstMinute.back, 'gold'); }
  }
}
function tutorialStep(dt) {
  if (!state.training || tutorial.step < 0) return;
  if (tutorial.ready > 0) { tutorial.ready -= dt; if (tutorial.ready <= 0) firstDone(); return; }
  if (state.fm && FM) { firstMinuteTick(dt); return; }
  if (tutorial.done) return;
  tutorial.t += dt; const st = tutorial.steps[tutorial.step];
  if (tutorial.t > 0.4 && !tutorial.held && st.check()) { Audio.chime(2); log(`${st.t}: done`, 'gold'); tutorialNext(); }
}

/* ================= player view and commands ================= */
const LOOK_RAD = 0.0022; // radians per count, at a sensitivity of 1
// hand: from the look keys (keyLook): the part of it that is a hand's way, for the swing and the guard. Their speed has the scope in it already, and up is up whatever Invert Y says: that is for a hand that pushes a mouse or a stick away, and a key is named Look up
function look(dx, dy, scale = SET.sens, turn = undefined, hand = null) {
  if (state.watching) { if (state.mode === 'play') watchLook(dx, hand && SET.invert ? -dy : dy, scale); return; }
  if (state.mode !== 'play' || state.paused) return; STARE.lookT = performance.now();
  noteLook(FLICK_BUF, hand ? hand[0] : dx, hand ? hand[1] : dy, performance.now()); if (guardHeld()) { const f = guardFlick(FLICK_BUF, performance.now(), turn); if (f) P.guardAt = f; } // the hand's way, for a swing pressed in the next moment (swingdir.js)
  const sens = LOOK_RAD * scale * (hand ? 1 : scopeLook(P.scopeK, P.aimK, P.aimZ)); if (SET.invert && !hand) dy = -dy;
  P.bodyQ.multiply(_q.setFromAxisAngle(Y_AXIS, -dx * sens));
  P.pitch = clamp(P.pitch - dy * sens, -1.9, 1.45);
  P.lookAcc += Math.abs(dx) + Math.abs(dy); P.manualLook += Math.hypot(dx, dy);
}
/* your up is the surface you are on (surfaceview.js), a setting, off in every room unless turned on: a view that turns by itself made people sick, however gently it turned (Natural Selection's makers built the same and left it out). The way back to a level view, Tuck twice, works either way.
   UP.shotT: the last shot or cut asked for, which the view holds still for */
const UP = { S: newSurfaceView(), C: newClimbWay(), tap: { at: -1e9 }, shotT: -1e9 }, surfaceOn = () => surfaceTurns(SET.surface, !!(world && world.gravity)); // (never where there is gravity: there the view's up is the world's up, and only his own look turns it)
function goLevel() { if (state.mode !== 'play' || state.paused || state.watching) return; if (VW.on) { VW.on = false; return; } /* (with the wall as his floor, level is the world's: the same way back as his View press) */ levelView(UP.S); P.levels++; Audio.tick(0.5); }
// what holds you: a hand or a crawl on it, or footing where there is gravity. A surface only brushed past is nobody's floor
const holds = s => !!s.contact && (s.grab || !!s.crawl || (!!world.gravity && s.contact.n.y >= GRAV.footing));
function turnView(s, dt) {
  const live = !!s && isActive(s) && state.mode === 'play' && !state.watching, n = live && !s.hold && !s.heldBy && holds(s) ? s.contact.n : null;
  P.pitch = stepSurfaceView(UP.S, { on: live && surfaceOn(), q: P.bodyQ, pitch: P.pitch, n, crawling: live && !!s.crawl, speed: live && s.crawl ? s.crawl.length() : 0, gravity: !!world.gravity, footing: GRAV.footing, ahead: live && s.crawl ? heldAhead : 0, motion: !!SET.motion && !REDUCED.matches, dt,
    busy: live && (P.aimK > 0.05 || P.scopeK > 0.05 || !!P.scope || !!s.arc || !!s.windup || performance.now() - UP.shotT < SV.still * 1000) });
}
const _m4 = new THREE.Matrix4();
function quatFromUpFwdCam(q, up, fwd) { // camera frame: -Z forward
  _v.copy(fwd).addScaledVector(up, -fwd.dot(up)); if (_v.lengthSq() < 1e-6) _v.set(0, 1, 0); _v.normalize();
  _v2.crossVectors(_v, up).normalize(); // right = fwd x up
  _m4.makeBasis(_v2, up, _v3.copy(_v).negate()); return q.setFromRotationMatrix(_m4);
}
const cameraForward = out => out.set(0, 0, -1).applyQuaternion(camera.quaternion);
// the eye and aim the sim should use: the body's eye point and the camera's look direction (camera may shake; aim must not)
const aimQ = new THREE.Quaternion();
function lookForward(out) { aimQ.copy(P.bodyQ).multiply(_q.setFromAxisAngle(X_AXIS, P.pitch)); return out.set(0, 0, -1).applyQuaternion(aimQ); }
// (in your own eyes the aim is the look. From behind it is turned to what is under the crosshair: thirdTurn)
function aimForward(out) { lookForward(out); return TP.on ? thirdTurn(out) : out; }
const aimEye = out => TP.on ? eyeOf(mySoldier(), out) : GRIP_CAM.k > 0 ? out.copy(GRIP_CAM.eye) : camera.getWorldPosition(out);
const chargeLevel = () => P.charge ? clamp((performance.now() - P.charge.t0) / 1000 / CHARGE_TIME, 0, 1) : 0;

const stickDir = { x: 0, y: 0 }; const pad = { lx: 0, ly: 0, rx: 0, ry: 0, connected: false, fire: false };
const comboOn = new Map(); // how many combos' steps hold Fire, Grab and Reload now
let touchFiring = false, touchGrab = false, padGrab = false, touchReload = false, padReload = false;
// each hand holds its own rope on its own key, and both can be out. A tap between two sim steps still fires it. As bits: 1 the left hand, 2 the right, and c.line is what they make
const LINE_WORD = [0, -1, 1, 2], handBit = side => side < 0 ? 1 : 2; let lineKeys = 0;
function lineDown(side) { if (state.mode === 'play' && !state.paused && me() && isActive(mySoldier())) { lineKeys |= handBit(side); P.pendingLine |= handBit(side); } }
const lineUp = side => { lineKeys &= ~handBit(side); };
// online the server's answer is a round trip away: each hand's press draws its rope and its let-go takes it down, from what the mirror sees, and the snapshots catch up (protocol.js)
function answerLine(s, word) {
  const was = P.lineSide; if (word === was) return; P.lineSide = word; if (!state.online || !s) return;
  const t = performance.now() / 1000;
  for (const side of [-1, 1]) { const on = word === side || word === 2, had = was === side || was === 2; if (on === had) continue;
    if (!on) { const there = ropeOn(s, side); if (there && net) ownMove(s, net.seq + 1, t); /* off the rope along where it was drawn going, not back to the snapshots' path */ letGoLine(s, side, t); if (there) { P.lineOffT = t; Audio.lineOff(0.8, side * 0.3); } continue; }
    aimForward(s.aim); bind(world); const a = canLine(s) ? pickAnchor(s, world, 0, side) : null; if (a) { if (net) ownMove(s, net.seq + 1, t); pressLine(s, side, a, t); Audio.lineFire(1, side * 0.3); } }
}
const _climbF = V3(), _climbW = V3(); // (scratch for climbWay)
/* on the wall (wallwalk.js): the combo's press xWall, in a room with gravity. The page holds Grab for him while it is on; the rules see Grab and his own move keys and nothing else, and the view is never turned for it */
const WL = { S: newWall(), near: null, nearT: -1, gap: 0, to: V3(), d: V3() };
// the unit way to the nearest wall a hand reaches from where he stands, or null: eight ways round him and the way he looks, level
function wallNear(s) { if (!s || !world || !world.gravity) return null; if (WL.nearT === world.tick) return WL.near; WL.nearT = world.tick; bind(world); let best = SIM_C.R + (s.contact ? WALL.reach : SIM_C.REACH), hit = false;
  for (let i = 0; i <= 8; i++) { if (i === 8) { lookForward(WL.d); WL.d.y = 0; if (WL.d.lengthSq() < 1e-4) continue; WL.d.normalize(); } else WL.d.set(Math.sin(i * Math.PI / 4), 0, Math.cos(i * Math.PI / 4)); const t = SIM_C.rayEnv(s.pos, WL.d); if (t < best) { best = t; WL.gap = t - SIM_C.R; WL.to.copy(WL.d); hit = true; } }
  return WL.near = hit ? WL.to : null; }
const wallAbleNow = () => wallAble(WL.S, { gravity: !!(world && world.gravity), near: wallNear(mySoldier()) });
const wallPress = () => { const near = wallNear(mySoldier()); /* (in the air there is no walk to it: Grab alone catches) */ if (near || WL.S.on) if (wallDown(WL.S, { gravity: !!world.gravity, near, gap: near && mySoldier().contact ? WL.gap : 0 })) Audio.tick(0.5); };
// what begins the player's wall combo on the device in his hands, as words for the hint; none when he has no such combo
const wallKeys = (id = 'xWall') => { const g = SET.touchKeys && SET.touchKeys.groups ? cleanKeys(SET.touchKeys).groups.find(q => q.c.some(c => c.id === id)) : null; if (!g) return ''; const f = form(); return f === 'key' ? (g.key ? chordOf(g.key).map(keyName).join(' + ') : '') : f === 'touch' ? g.n : padName('c' + g.k); };
const wallHeld = s => !!s.contact && s.contact.n.y < GRAV.footing && (s.grab || !!s.crawl);
function wallCue(s) { if (!world.gravity) return ''; const vk = wallKeys('xView'), v = vk && viewAbleNow() ? say(VW.on ? WORDS.grav.hints.viewOn : WORDS.grav.hints.view, { keys: vk }) : ''; const keys = wallKeys(); if (!keys) return v; const a = { keys }; return [WL.S.on ? say(WORDS.grav.hints.wallOn, a) : !(wallHeld(s) && s.wantGrab) && wallNear(s) ? say(WORDS.grav.hints.wall, a) : '', v].filter(Boolean).join('   '); }
// the combo for it, put among the player's own when he has none (the test room does, once): Shift and C when nothing of his has them
/* the wall as the floor (wallview.js): the combo's press xView, only on a wall. His view turns because he pressed, and back when he presses again or leaves the wall; nothing else turns it */
const VW = newWallView(), viewAbleNow = () => { const s = mySoldier(); return viewAble(VW, !!s && !!world && !!world.gravity && isActive(s) && wallHeld(s) && !s.hold); }, viewPress = () => { if (viewDown(VW, { wall: viewAbleNow() })) Audio.tick(0.5); };
const wallRekey = () => { let n = 0; const v = withGroups(SET.touchKeys, l => { n = wallMoved(l); }); if (n) takeTouch(v); return n; };
function wallCombo(n = 'wall') { const G = cleanKeys(SET.touchKeys).groups, r = READY.find(q => q.n === n), k = freeSlot(G); if (k < 0 || G.some(g => g.c.some(c => c.id === r.c[0].id))) return false; takeTouch(withGroups(SET.touchKeys, l => { l.push({ k, n: WORDS.set.combos.readyNames[n], i: r.i, all: 1, c: r.c, ...(l.some(g => g.key && g.key.join() === r.key.join()) ? {} : { key: r.key }) }); })); return true; }
// do his own move keys point away from the wall the press is walking him to?
const wallAway = c => heldMoving(c) && (_v.set(c.move[0], 0, -c.move[1]).applyQuaternion(P.bodyQ).dot(WL.to) < -0.3);
// pushing against a wall with the street under his soles (groundpose.js)
const onFeetAtWall = s => atWall(s, world.gravity, () => { bind(world); return SIM_C.rayEnv(s.pos, DOWN); }), DOWN = V3(0, -1, 0);
// a room whose row has a run and a person's jump (moves.js): Grab held is the sprint too, and Space is a jump on the press
const runsHere = () => !!world && world.gravity > 0 && !!world.mv && !!world.mv.run, jumpsHere = s => !!world && world.gravity > 0 && !!world.mv && !!world.mv.jump && !!s && !wallHeld(s) && !s.hold;
// the legs coil while Push is held, and a ring shows it: not where the press itself is the jump
const coils = s => !!P.charge && !P.charge.air && !jumpsHere(s);
const heldMoving = c => Math.hypot(c.move[0], c.move[1]) > 0.05;
function buildCommand() {
  const c = emptyCommand(), s = mySoldier();
  c.q = P.bodyQ.toArray(); aimForward(_v); c.aim = _v.toArray(); c.loose = !SET.autoCatch && !world.gravity && TL.look === 'classic'; c.autoCatch = !c.loose; /* (Auto grab off: a surface keeps you while Grab is held and no longer. Gestures has no Grab button and Two thumbs has it only once you touch, so those two still catch) */ c.trim = !!SET.trim; c.left = !!SET.lefty; c.slab = state.mode === 'play' && !state.paused && !GH.on && (wrist.face !== 'rest' || window.__holdthat?.slabUp === true);
  if (GH.on) { ghostCommand(); if (P.pendingOrders.length) c.order = P.pendingOrders.shift(); }
  else if (state.mode === 'play' && !state.paused) {
    if (s && !isActive(s)) { P.bladeHold = null; lineKeys = 0; P.pendingLine = 0; } // a press from this life must not throw the next suit's blade, or fire its line
    // hand-over-hand intent in the body's terms: the sim turns it into a direction along the surface
    let mx = 0, my = 0;
    if (held(keys, 'forward')) my += 1; if (held(keys, 'back')) my -= 1; if (held(keys, 'right')) mx += 1; if (held(keys, 'left')) mx -= 1;
    my += -stickDir.y - pad.ly; mx += stickDir.x + pad.lx;
    c.move = [clamp(mx, -1, 1), clamp(my, -1, 1)];
    const gk = (held(keys, 'grab') && !GU.used) || touchGrab || padGrab || comboOn.has('tGrab') || P.pendingGrab; c.grab = gk || !!(P.charge && !P.charge.air && s && s.contact); if (runsHere()) c.sprint = gk; /* (one key: the rules say which of the two counts, run.js) */ P.pendingGrab = false; if (WL.S.on) { if (!s || !isActive(s)) Object.assign(WL.S, newWall()); else { wallStep(WL.S, { steep: wallHeld(s), hand: wallHeld(s) && !!s.grab, away: wallAway(c), dt: STEP }); if (WL.S.on) c.grab = true; } } c.both = gk && !!s && swordOut(s); // (with the sword out Grab is the other hand on it too: twohand.js) (GU.used: the sandbox's Shift went to Use for this press)
   c.sight = (P.aimK || 0) > 0.25; if ((P.aimK || 0) > 0.1 || (P.scopeK || 0) > 0.1) { /* (aiming slows him wherever he is, on foot, in the air and on a rope: Hillel's rule) */ c.move = [c.move[0] * 0.35, c.move[1] * 0.35]; c.sprint = false; }  behaveTick();
    if (state.online && s) s.wantGrab = c.grab; // the fold on the mirror runs down as the key says (protocol.js)
    // (where Tuck is the roll a tap counts as held for a little over a quarter of a second, ROLLPOSE.press: let go just before the ground, it is still a roll; on the ground in stance mode send the exact key state, plus any fast tap before the next tick)
    c.tuck = P.tucked || !!P.tuckPending || (!!world.gravity && !!world.roll && !(world.stance && s && s.contact) && pressCounts(performance.now(), P.rollAt)); P.tuckPending = false; c.charge = chargeLevel(); if (P.charge && world.mv.jump && world.gravity) c.charge = Math.max(c.charge, 0.01); /* (a jump goes on the press: the key is down from its first tick) */
    c.line = LINE_WORD[lineKeys | P.pendingLine]; P.pendingLine = 0; answerLine(s, c.line);
    // (a click is one shot of a weapon in the hand; on the machine gun, and with the flash gun at a fire rate above Normal, the button held down keeps it firing, as a thumb on Fire and a pad's trigger do)
    c.fire = P.pendingFire || touchFiring || pad.fire || comboOn.has('tFire') || (mouseFire && (!!gunOf(world, s) || holdFires(world, s))); const pressed = P.pendingSlash || P.pendingFire || (c.fire && !P.fireWas); P.fireWas = c.fire; P.pendingFire = false;
    if (P.pendingPush) { c.push = P.pendingPush; P.pendingPush = null; }
    if (P.kickAt != null && performance.now() - P.kickAt > KICK_HOLD * 1000) { P.kickAt = null; P.pendingKick = 2; } c.kick = P.pendingKick || 0; P.pendingKick = 0;
    c.takeover = P.pendingTakeover && !LT.on; P.pendingTakeover = false;
    c.slash = P.pendingSlash; if (c.slash || (c.fire && !!s && swordOut(s))) { const fl = pressed ? flickOf(FLICK_BUF, performance.now()) : null; const ahead = c.move[1] > 0.5 && Math.abs(c.move[0]) < 0.4; c.thrust = ahead && (!fl || guardHeld()); c.move = swingMove(c.move, fl); } /* (the hand's flick is the way of the press, and only then: with a thumb held on Fire the stick goes on walking you) (forward and the click: struck forward; out of the guard, where the mouse turns the blade, whatever the hand was doing: the stab) */ c.throw = P.pendingThrow; c.swap = P.pendingSwap; c.stow = P.pendingStow; P.pendingSlash = P.pendingThrow = P.pendingSwap = P.pendingStow = false;
    // the action (the machine gun), a weapon by its number, and the one held before: each an edge, sent once
    c.reload = held(keys, 'reload') || touchReload || padReload || comboOn.has('tReload'); // (held: a tap changes the magazine, held on it tops them up)
    c.use = P.pendingUse; c.slot = P.pendingSlot; c.last = P.pendingLast; P.pendingUse = P.pendingLast = false; P.pendingSlot = 0;
    c.lay = P.pendingLay; c.detonate = P.pendingDet; P.pendingLay = P.pendingDet = false; // mines: each an edge
    if (s && behaveOn('hands') && handsFree(s)) c.fire = c.slash = false; // the hands experiment's free hands: the trigger and the blade button take no weapon out
    if (P.pendingSoft) { c.fire = c.soft = true; P.pendingSoft = false; } // the right button with a grenade in the hand: a short throw
    if (P.pendingNade) { c.slot = NADE_SLOT; c.fire = true; P.pendingNade = false; } else if (P.nadeBack != null && performance.now() / 1000 > P.nadeBack) { c.last = true; P.nadeBack = null; } // a grenade on its own key (throwNade)
    c.guard = (P.bladeHold != null || P.pendingGuard) && guardable(s) && ((!c.fire && !c.slash) || c.thrust) && !c.throw && !c.swap && !c.last; if (c.guard) c.guardAt = P.guardAt || GUARD_SIDE[mainHand(s)]; P.pendingGuard = false; // (a cut or a throw lowers the guard for itself, and the rules lower it for the stab, which only a raised guard gives; and a tap that goes back to the last weapon must not draw the blade again)
    if ((isTouch || input.pad) && (c.fire || c.slash || c.throw) && !aimAssistHand(s)) assistAim(c);
    else if (KL.on && SET.keyAim && KL.at > KL.mouseAt && (c.fire || c.slash || c.throw) && s && !aimAssistHand(s) && !s.carry && !c.soft && s.hand !== 'grenade' && c.slot !== NADE_SLOT) assistAim(c, true); // (not what is thrown in an arc, or through a ring: there the player aims off on purpose; firearms use sight-fix aim assist instead of bending shots)
    if (P.pendingOrders.length) c.order = P.pendingOrders.shift(); // (one a command, in the order given: two given inside one slow frame both go)
    if (s && s.crawl && s.contact) { P.crawled += s.crawl.length() * STEP; P.crawlTick += runsHere() && s.contact.n.y >= GRAV.footing ? 0 : STEP; /* (on legs with weight each foot is heard as it comes down: footSounds) */ if (P.crawlTick > 0.42) { P.crawlTick = 0; Audio.crawlTick(0.8); } }
  }
  // a mixed battle: your own loadout, sent as the battle starts and again when the pick changes
  if (OPS.length) c.sbx = OPS.splice(0, 8);
  { const a = armToSend(world, me(), myPick(SET), armSent); if (a) { c.arm = a; armSent = a; } }
  // walking and hand over hand go where you look, not to what the crosshair is on. Everything else keeps the aim, and a blow on its way does too: the rules read the aim again when it lands
  // (with the view on the surface they go the way the picture shows, up the floor you stand on: surfaceWay)
  if (c.fire || c.slash || c.throw) UP.shotT = performance.now();
  const climbs = s && s.contact && holds(s) && heldMoving(c) && !s.hold && !s.arc && !s.windup && !(c.fire || c.slash || c.throw || c.line || c.kick || c.guard || c.push);
  if (climbs && surfaceOn()) { const k = surfaceWay(UP.S, P.bodyQ, s.contact.n, _v); c.move = [c.move[0] * k, c.move[1]]; _v.toArray(c.aim); }
  else if (TP.on && s && s.contact && heldMoving(c) && !s.hold && !s.arc && !s.windup && !(c.fire || c.slash || c.throw || c.line || c.kick || c.guard || c.push)) lookForward(_v).toArray(c.aim);
  // (and with a level view, round a ledge the way they were going: climbWay. Where walls are run along, moves.js wall.run, the rules do that themselves and the page sends only the look: with the wall as his floor, the body's own forward)
  if (world && world.gravity && world.mv.wall && world.mv.wall.run) { if (VW.on && climbs) viewAhead(P.bodyQ, _climbF).toArray(c.aim); }
  else if (!surfaceOn() && climbWay(UP.C, climbs && world.gravity ? s.contact.n : null, VW.on ? viewAhead(P.bodyQ, _climbF) : lookForward(_climbF), P.bodyQ, _climbW, VW.on)) _climbW.toArray(c.aim);
  else if (VW.on && climbs && wallHeld(s) && viewWay(P.bodyQ, s.contact.n, _v)) _v.toArray(c.aim); // (the wall is his floor: W is where he looks along it, as on the street)
  if (wallGoes(WL.S) && s && !s.hold && wallNear(s)) { c.move[0] = 0; c.move[1] = 1; c.aim[0] = WL.to.x; c.aim[1] = 0; c.aim[2] = WL.to.z; } // (the wall press: a lean into the wall he is against, or the step to it, puts a hand on it; then every key is his)
  heldAhead = c.move[1]; heldMove = Math.hypot(c.move[0], c.move[1]); // (the holder's view turns with the pair while the move keys climb him round: heldView)
  return c;
}
// a thumb or a stick cannot aim like a mouse: a shot, a cut or a throw that would just miss an enemy's chest is
// pulled onto it, within a few degrees and only with a clear line. The gun's own spread still applies.
// keyed: aimed with the look keys, which are slow up and down: far that way and hardly to the sides (nomouse.js helpReach)
const ASSIST_DEG = 3.5, _ae = V3(), _aa = V3(), _at = V3();
function assistAim(c, keyed = false) {
  const s = mySoldier(); if (!s || !isActive(s)) return;
  // from the eye, not the view stepped back in a grip
  aimEye(_ae); _aa.fromArray(c.aim); let best = null, bc = keyed ? 0 : Math.cos(ASSIST_DEG * Math.PI / 180); const up = keyed && _v2.set(0, 1, 0).applyQuaternion(aimQ).toArray(), zoom = keyed && scopeLook(P.scopeK, P.aimK, P.aimZ);
  for (const m of world.soldiers) {
    if (m.army.side === s.army.side || m.dormant || !isActive(m)) continue;
    _at.copy(m.pos).addScaledVector(m.up, 0.25).sub(_ae); const d = _at.length(); if (d > 90 || d < 0.5) continue;
    const cos = keyed ? helpReach(c.aim, up, _at.toArray(), d, zoom) : _at.dot(_aa) / d; if (cos > bc) { bc = cos; best = m; }
  }
  if (!best) return; bind(world);
  _at.copy(best.pos).addScaledVector(best.up, 0.25);
  if (los(_ae, _at)) c.aim = _at.sub(_ae).normalize().toArray();
}
// the kick, on the wheel's press: a tap is one foot; still down KICK_HOLD s later the other foot comes up too, and it lands later and harder (KICK in the rules, which time both from the press)
const KICK_HOLD = 0.13;
function kickDown() { const s = mySoldier(); if (state.mode !== 'play' || state.paused || GH.on || !s || !isActive(s)) return; if (s.fr.legs) { flashStatus('Legs frozen · no kick'); return; } P.pendingKick = 1; P.kickAt = performance.now(); }
// push input: press starts coiling, release pushes. When your suit is out, the same press jumps bodies
// knees drawn up are a shield, not a spring: the sim refuses every push then (world.applyCommand), so the press says so and the preview and the button do not promise one. Frozen legs are the shield already and the hands are free
const kneesUp = s => P.tucked && !world.gravity && !s.fr.legs;
// a press of Push that has no time to coil: in the air, in a landing (isKick), or going past a surface that does not hold him (Auto grab off)
const kicksNow = s => isKick(s) || !SET.autoCatch && !world.gravity && !s.grab && !s.crawl && s.vel.lengthSq() > 1;
function pushDown() {
  if (state.mode !== 'play' || state.paused || !me()) return; if (GH.on) { ghostEnter(); return; }
  if (!isActive(mySoldier())) { if (canTakeover(world, myPilot)) P.pendingTakeover = true; return; }
  const s = mySoldier();
  if (s.fr.legs) { if (canLetGo(s)) P.pendingPush = { dir: aimForward(V3()).toArray(), power: 0 }; else flashStatus('Legs frozen · no push'); return; }
  if (kneesUp(s)) { P.charge = null; flashStatus('Knees up · no push'); return; }
  // only solid footing lets you coil: anywhere else a kick fires on the press, with a moment's grace if nothing is in reach yet
  if (kicksNow(s)) { const dir = aimForward(V3()); P.pendingPush = { dir: dir.toArray(), power: KICK_POWER, kick: true }; if (state.online) predictPush(dir, KICK_POWER); if (jumpsHere(s)) P.charge = { t0: performance.now(), full: false, air: true }; /* (just past an edge or just before the ground the press is a jump still, as high as the key is held: the rules read `charge`) */ return; }
  if (!P.charge) P.charge = { t0: performance.now(), full: false };
}
function pushUp() {
  if (!P.charge) return; const power = chargeLevel(), air = P.charge.air; P.charge = null; if (air) return; // (its push went with the press)
  if (state.mode !== 'play' || !me()) return;
  if (kneesUp(mySoldier())) { flashStatus('Knees up · no push'); return; } // tucked during the coil: no push
  if (mySoldier().fr.legs) { flashStatus('Legs frozen · no push'); return; } // the legs were shot during the coil: that push is gone, and a let-go takes a fresh press
  const dir = aimForward(V3());
  P.pendingPush = { dir: dir.toArray(), power, body: true }; // (body: someone in front of you takes the kick)
  if (state.online) predictPush(dir, power);
  dlog('push', Object.assign({ power: +power.toFixed(2) }, snap()));
}
// online, the push only takes effect when the server's snapshot comes back. Start moving now, the way the
// server will move us, so the push answers the key instead of a round trip later
function predictPush(dir, power) {
  const s = mySoldier(), src = pushSource(world, myPilot); if (!src || s.block || src.kick) return; // (a kick at a body moves him, not you: the server's snapshot shows it)
  ownMove(s, net ? net.seq + 1 : null, performance.now() / 1000, pushExit(s, dir, pushLegs(!src.other && wallKick(s), power, PUSH_MIN, PUSH_MAX), src.n, src.other || null, V3())); s.contact = null; s.grab = false; // (and the snapshots from before the server heard it do not pull you back: ownMove)
}
function playerFire() { if (state.mode === 'play' && !state.paused && me() && isActive(mySoldier())) P.pendingFire = true; }
// the blade button. With the gun out it draws the blade and cuts, on the press. With the blade out it is the guard for as long as it is held: the trigger cuts, and lowers the guard for that cut; the throw has its own key and its own button on a phone (and, with the Roll and Set down keys on, Set down with the guard held).
// Carrying a flag there is nothing to guard with: a hold of a third of a second or more throws the flag. The Drift's claws cut on a tap
const BLADE_HOLD = 0.3;
// the hold is timed between the input events' own timestamps, so a slow frame cannot turn a tap into a throw
const guardable = s => !!s && !s.zombie && !s.carry;
const guardHeld = () => P.bladeHold != null && guardable(mySoldier());
// With the M24 in hand it is the scope instead, for as long as it is held (scope.js bladePress decides; scopeOk false: a phone, whose Blade button always goes to the blade and whose scope has a button of its own).
// P.scope: false, 'hold' (a button held) or 'toggle' (a phone's Scope button, on until it is tapped again). Nothing of it is in the command
function bladeDown(t = performance.now(), scopeOk = true) { if (state.mode !== 'play' || state.paused || !me() || !isActive(mySoldier())) return; const s = mySoldier(), m = bladePress(s, scopeOk); P.bladeFrom = s.hand; if (m === 'scope') { P.scope = 'hold'; return; } if (m === 'aim') { P.aimAt = t; return; } if (m === 'soft') { P.pendingSoft = true; return; } if (m === 'cut') { bladeSlash(); return; } P.bladeHold = t; P.pendingGuard = guardable(s); P.guardAt = guardFlick(FLICK_BUF, t, FLICK.min); }
function bladeUp(t = performance.now()) { if (P.scope === 'hold') P.scope = false; if (P.aimAt != null) { P.aimAt = null; return; } if (P.bladeHold == null) return; const held = (t - P.bladeHold) / 1000; P.bladeHold = null; if (guardable(mySoldier())) return; if (held >= BLADE_HOLD) bladeThrow(); else bladeSlash(); }
function bladeSlash() { if (state.mode === 'play' && !state.paused && me() && isActive(mySoldier())) P.pendingSlash = true; }
function stowHands() { if (state.mode === 'play' && !state.paused && me() && isActive(mySoldier())) P.pendingStow = true; }
function swapWeapon() { if (state.mode === 'play' && !state.paused && me() && isActive(mySoldier())) P.pendingSwap = true; }
// the action: take the machine gun in reach, or leave the one you are on. A weapon by its number (a place in the rules' SLOTS, from 1), and the one held before this one
const canAct = () => state.mode === 'play' && !state.paused && me() && isActive(mySoldier());
function useAction() { if (canAct()) P.pendingUse = true; }
// in the cell what he says out loud (the talk key, Voice orders) is said to the guard: a sentence a press, however many he said in one breath (sorry.js)
PLEAD.press = useAction; function pleads() { const n = PLEAD.on ? sorryHeard(VOICE.heard, PLEAD.next) : 0; for (let i = 0; i < n; i++) setTimeout(() => { if (PLEAD.on) useAction(); }, i * 1100); return n > 0; }
function drawSlot(n) { if (canAct()) P.pendingSlot = n; }
// the wheel goes through what you carry, in the order of the number keys, round the ends: down the next, up the one before. A notch is a weapon, and a pad under two fingers, which sends a stream, gives one at a time.
// Online the hand answers a moment later, so it counts on from the one asked for: two quick notches are two weapons on
const WHEEL = { notch: 40, gap: 110, sum: 0, at: -1e9, to: null };
function wheelWeapon(dy, now = performance.now()) {
  if (!canAct()) return; if (now - WHEEL.at > 300 || Math.sign(dy) !== Math.sign(WHEEL.sum)) WHEEL.sum = 0; WHEEL.sum += dy; if (Math.abs(WHEEL.sum) < WHEEL.notch || now - WHEEL.at < WHEEL.gap) return;
  const s = mySoldier(), d = Math.sign(WHEEL.sum), asked = now - WHEEL.at < 500 && WHEEL.to; WHEEL.sum = 0; WHEEL.at = now; bind(world); const has = kitOf(s, world);
  if (behaveOn('hands')) { const to = ringStep(has, asked || (handsFree(s) ? HANDS : s.hand), d, true); WHEEL.to = to; if (to === HANDS) handsNow(); else if (to) drawSlot(SLOTS.indexOf(to) + 1); return; } // the hands experiment: hands are the ring's first place (sbxbehave.js)
  const i = has.indexOf(has.includes(asked) ? asked : s.hand || s.handWas); if (has.length < 2 && s.hand) return;
  const to = has[i < 0 ? 0 : (i + d + has.length) % has.length]; WHEEL.to = to || null; if (to) drawSlot(SLOTS.indexOf(to) + 1);
}
window.addEventListener('wheel', e => { if (state.mode !== 'play' || state.paused || state.watching || !(document.pointerLockElement || P.dragLook)) return; e.preventDefault(); if (wrist.menu) { watchWheel(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY); return; } if (GH.on) { if (INS.on) inspectZoom(e.deltaY); else if (GH.hold) ghostReel(GH, e.deltaY > 0 ? -1 : 1); return; } if (ordersUp()) { ordersWheel(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY); return; } wheelWeapon(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY); }, { passive: false });
function drawLast() { if (canAct()) P.pendingLast = true; }
// mines, in a battle with them: lay one on what you touch, or set off every one of yours (the rules say why not, as a deny)
function layMine() { if (canAct() && world.minesOn) P.pendingLay = true; }
function setOffMines() { if (canAct() && world.minesOn) P.pendingDet = true; }
// the blade is out (or a grenade is in hand) and there is a weapon to go back to: a phone has no Last weapon key, so a tap of its Blade button is then the way back (scope.js tapSwaps). What it goes to, or null
const swapTap = s => { if (!s) return null; bind(world); const nx = lastWeapon(s); return tapSwaps(s, nx) ? nx : null; };
/* a grenade on its own key: thrown at once, and the weapon in hand comes back. The rules have no throw that leaves the hand as it is, so the client asks for it in two commands: the grenade's
   slot with the trigger in one (the rules draw before they fire), and Last weapon once the throw is seen (its `grenade` event), or after NADE_BACK seconds if it never came (a trigger still cooling) */
const NADE_SLOT = SLOTS.indexOf('grenade') + 1, NADE_BACK = 0.4;
const nadeCarried = () => { const s = mySoldier(); return !!s && carries(world, 'grenade', s) && (s.grenades || 0) > 0; };
function throwNade() { if (!canAct() || !nadeCarried() || mySoldier().fr.arms) return; const s = mySoldier(); P.pendingNade = true; P.nadeBack = s.hand !== 'grenade' && !handsFree(s) ? performance.now() / 1000 + NADE_BACK : null; }
// how much of the M24's bolt is left to work, 1 just fired to 0 ready. A mirror's suit has no fireCd: online it is timed from your own shot
const boltOf = s => s.hand !== 'm24' ? 0 : boltLeft(state.online ? gunGap(world, 'm24') - (performance.now() - P.boltT) / 1000 : s.fireCd, gunGap(world, 'm24'));
function bladeThrow() { if (state.mode === 'play' && !state.paused && me() && isActive(mySoldier())) P.pendingThrow = true; }
// in a room with gravity Tuck's press is the roll, so there the key is held, not a toggle: a toggle would make every second press a release
// a tap keeps the knees up until the next one; held longer than TUCK_HOLD, they come down as the key does. Under gravity it is only ever held
const TUCK_HOLD = 250;
function tuckUp() { if (world && (world.gravity || (P.tuckT && performance.now() - P.tuckT >= TUCK_HOLD))) P.tucked = false; P.tuckT = 0; }
// (twice quickly, on any device: the way back to a level view. The two presses undo each other, so your knees stay as they were)
function toggleTuck(v) { if (v !== false && doubleTap(UP.tap, performance.now())) goLevel(); if (v === undefined && world && world.gravity) v = true; P.tuckT = performance.now(); if (v && world && world.gravity) P.rollAt = P.tuckT; const s = mySoldier(); if (!s || s.full) return; P.tucked = v === undefined ? !P.tucked : v; if (P.tucked) P.tuckPending = true; if (kneesUp(s)) P.charge = null; Audio.click(); } // tucking mid-coil cancels the charge
function orderFromPlayer(kind) {
  if (!me()) return;
  let star = -1;
  if (kind === 'hold') { const o = TP.on ? aimEye(V3()) : camera.getWorldPosition(V3()), d = TP.on ? aimForward(V3()) : cameraForward(V3()); let bt = Infinity;
    bind(world); for (const st of world.stars) { const t = rayAABB(o, d, st); if (t > 0 && t < bt) { bt = t; star = st.i; } } }
  if (P.pendingOrders.length < 12) P.pendingOrders.push({ which: P.selected, kind, star });
}
/* Voice orders: the talk key held opens the microphone, let go it gives what was heard as the keys would (a squad's key, then the order's), through
   orderFromPlayer. What is not an order gives nothing but a flicker of the orders panel. The words and the recogniser are voicewords.js and voiceorders.js */
const TALK = { on: false, cueT: 0, asked: false, badgeT: 0, raf: 0 };
const orderCue = (cls, on) => { const o = $('orders'); if (o) o.classList.toggle(cls, on); };
function unheard() { orderCue('hearing', false); orderCue('unheard', false); void $('orders').offsetWidth; orderCue('unheard', true); clearTimeout(TALK.cueT); TALK.cueT = setTimeout(() => orderCue('unheard', false), 700); }
function voiceOrder(m) {
  if (pleads()) return;
  if (!m) { unheard(); return; }
  if (state.mode !== 'play' || state.paused || state.watching || !me()) return;
  if (m.which != null) { P.selected = m.which; renderToons(); updateOrdersUI(); }
  orderFromPlayer(m.kind);
}
// who hears it: the built-in recogniser, or the player's own dictation typing into the orders panel's field. A touch screen has only the second
const voiceBy = () => isTouch || SET.voiceBy === 'own' ? 'own' : 'vosk';
/* Your own: the talk key (or Say, on a touch screen) opens a small field in the orders panel and gives it the keyboard, so whatever dictation the
   player has (Windows voice typing, macOS Dictation, a phone keyboard's microphone) types into it. Enter, the talk key let go, or a second with no
   new words sends it; it is read as a heard order is (voicewords.js matchTyped). No microphone is asked for here: the dictation is the system's */
const DICT = { open: false, held: false, quiet: 0, idle: 0 }; // held: the talk key went down to open it, and is not up yet (a K typed in the field is a letter)
function dictateOpen() {
  if (DICT.open || state.mode !== 'play' || state.paused || state.watching) return; const f = $('dictate');
  f.value = ''; f.hidden = false; DICT.open = true; orderCue('hearing', true); f.focus({ preventScroll: true });
  clearTimeout(DICT.idle); DICT.idle = setTimeout(dictateClose, 10000);
}
function dictateClose() { clearTimeout(DICT.quiet); clearTimeout(DICT.idle); if (!DICT.open) return; DICT.open = false; const f = $('dictate'); f.hidden = true; f.value = ''; orderCue('hearing', false); document.body.classList.remove('orders-open'); focusGame(); }
function dictateSend() { const t = $('dictate').value; dictateClose(); if (t.trim()) { const m = matchTyped(t, orderWords()); VOICE.heard = t.trim(); talkBadge('heard', m); voiceOrder(m); } }
$('dictate').addEventListener('input', () => { clearTimeout(DICT.quiet); clearTimeout(DICT.idle); DICT.idle = setTimeout(dictateClose, 10000); DICT.quiet = setTimeout(dictateSend, 1000); });
// the talk key held down repeats into the field: those repeats are not words (a K typed by hand is). Enter sends, Esc puts it away
$('dictate').addEventListener('keydown', e => { if (e.code === KEY.talk && e.repeat) { e.preventDefault(); return; } if (e.key === 'Enter') { e.preventDefault(); dictateSend(); } else if (e.key === 'Escape') { e.preventDefault(); dictateClose(); } });
$('dictate').addEventListener('blur', () => setTimeout(() => { if (DICT.open && document.activeElement !== $('dictate')) dictateClose(); }, 0));
// the talk key with voice orders off turns them on (the built-in listener unless the player chose their own), rather than doing nothing
function voiceByKey() { if (!BESIDE) return; SET.voice = 1; saveSettings(); renderKeymap(); if (voiceBy() === 'vosk') { TALK.asked = true; voiceOn(orderWords()); } voiceSays(VOICE); if (voiceBy() === 'own') talkDown(); }
// two on two computers who may talk: the key is for the friend then, and gives no order (pairtalk.js)
const friendIs = () => world && world.pilots[1 - myPilot] ? world.pilots[1 - myPilot].soldier : null, /* alone too, on our own network: in a game of his own he says something and hears it said aloud. It goes nowhere; what is an order, or a word to the guard, is one all the same */ ALONE = BESIDE && !DUO && !isTouch && tailnetPage(location), PT = BESIDE && DUO && DUO.far || ALONE ? pairTalk({ allowed: ALONE ? () => state.mode === 'play' && !state.online && !state.watching && !state.attract : () => !!DUO.on && DUO.talk(), send: ALONE ? t => { if (pleads()) return; const m = SET.voice && matchTyped(t, orderWords()); if (m) voiceOrder(m); } : DUO.tell, https: ALONE ? () => TRY && TRY.secureAddress ? TRY.secureAddress() : '' : DUO.https, hasKey: () => !!KEY.talk, name: () => label(friendIs()), away: () => { const f = friendIs(), m = mySoldier(); return f && m ? f.pos.distanceTo(m.pos) : 0; }, volume: () => Audio.muted ? 0 : SET.sfx / 100,
  ears: { state: () => VOICE.state, why: () => voiceText(VOICE) || '', live: () => VOICE.live, load: ask => voiceOn(orderWords(), { ask }), hold: holdToDictate, letGo: letGoDictated } }) : null;
function talkDown() { if (PT && PT.on()) { PT.down(); return; } ordersOpen(6); if (voiceBy() === 'own') { dictateOpen(); DICT.held = DICT.open; return; } if (TALK.on || VOICE.state !== 'ready') { if (!TALK.on) { unheard(); const t = voiceText(VOICE); if (t) flashStatus(t); if (['nomic', 'failed'].includes(VOICE.state)) { TALK.asked = true; voiceOn(orderWords()); } } return; } TALK.on = true; if (PLEAD.on) voiceMore(SORRY_WORDS); orderCue('hearing', true); talkBadge('listen'); holdToTalk().then(ok => { if (!ok && TALK.on) { TALK.on = false; unheard(); talkBadge('heard', null); } }); }
function talkUp() { if (PT) PT.up(); if (DICT.open) { const h = DICT.held; DICT.held = false; if (h && $('dictate').value.trim()) dictateSend(); return; } if (!TALK.on) return; TALK.on = false; orderCue('hearing', false); talkBadge('wait'); letGo().then(m => { talkBadge('heard', m); voiceOrder(m); }); }
// the badge in the middle of the screen: Listening with the microphone's level while the key is held, then what was heard and the order it gave, so a player talking sees he was heard
function talkBadge(how, m) {
  const S = WORDS.set.voice, el = $('talkBadge'), says = $('talkSays'); clearTimeout(TALK.badgeT); cancelAnimationFrame(TALK.raf);
  el.hidden = false; el.dataset.s = how;
  if (how === 'listen' || how === 'wait') { says.textContent = S.listening; const lv = $('talkLevel'), tick = () => { lv.style.transform = `scaleX(${Math.min(1, VOICE.level * 8).toFixed(3)})`; if (TALK.on) TALK.raf = requestAnimationFrame(tick); }; tick(); return; }
  const t = VOICE.heard; if (PLEAD.on && sorryHeard(t, PLEAD.next)) { el.hidden = true; return; } el.dataset.s = m ? 'ok' : 'miss';
  says.textContent = m ? `${S.heard({ t })}: ${S.orders[m.kind] || m.kind}` : t ? `${S.heard({ t })}: ${S.notOrder}` : S.nothing;
  TALK.badgeT = setTimeout(() => { el.hidden = true; }, 2600);
}
/* the orders panel folds to one line (who they go to, what they were last told, the five keys) and opens while it is of use: a squad picked, an order given, the talk key held, the first seconds of a battle.
   Always open by a setting, while the mouse is free to press it, and on a phone, where a button opens it */
const ORD = { until: 0, w: null };
// (peek: an order being given, which shows the panel even where the layout hides it: the default does, and an army is commanded through it)
function ordersOpen(secs = 4, peek = true) { ORD.until = Math.max(ORD.until, performance.now() + secs * 1000); if (peek) ORD.peek = Math.max(ORD.peek || 0, performance.now() + secs * 1000); }
/* the orders' key: the list under the hand, as a radio menu in the shooters everybody knows. A number gives the order on that line, or the wheel lights one and a click gives it; the key again goes on to the next squad.
   Given, or left alone for a few seconds, it closes and the numbers are the weapons' again */
const OL = { until: 0, at: -1, dy: 0 }, ORDER_KEYS = () => ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].map(c => readyNow === LEFT_MOUSE ? mirrorKey(c) : c);
const ordersUp = () => OL.until > 0 && state.mode === 'play' && !state.paused && !GH.on;
function ordersKey() {
  if (!me() || !world || world.arena || state.watching) return; if (ordersUp()) { P.selected = P.selected === 'all' ? 0 : P.selected === 4 ? 'all' : P.selected + 1; } else { OL.at = -1; OL.dy = 0; }
  OL.until = performance.now() + 6000; ordersOpen(6); renderToons(); updateOrdersUI(); renderOrderKeys(); Audio.click();
}
function ordersShut() { if (!OL.until) return; OL.until = 0; OL.at = -1; renderOrderKeys(); renderToons(); }
function ordersGive(i) { orderFromPlayer(ORDER_ACTIONS[i]); Audio.click(); ordersShut(); }
function ordersWheel(dy) { OL.dy += dy; if (Math.abs(OL.dy) < 40) return; const n = ORDER_ACTIONS.length; OL.at = OL.at < 0 ? (OL.dy > 0 ? 0 : n - 1) : (OL.at + Math.sign(OL.dy) + n) % n; OL.dy = 0; OL.until = performance.now() + 6000; ordersOpen(6); renderOrderKeys(); Audio.tick(0.3); }
function updateOrdersFold() {
  if (OL.until && (performance.now() > OL.until || !ordersUp())) ordersShut();
  const o = $('orders'), w = ourArmy(); if (ORD.w !== world) { ORD.w = world; ordersOpen(10, false); ORD.peek = 0; }
  const open = isTouch || !!SET.ordersOpen || DICT.open || TALK.on || !document.pointerLockElement && !input.pad && !P.dragLook || performance.now() < ORD.until; o.classList.toggle('folded', !open); o.classList.toggle('peek', DICT.open || TALK.on || performance.now() < ORD.peek); if (open) return;
  const kinds = [...new Set((P.selected === 'all' ? w.orders : [w.orders[P.selected]]).map(x => x && x.kind))], k = kinds.length === 1 && kinds[0] ? ORDER_NAMES[kinds[0]] : ''; txt($('ordersNow'), k || WORDS.hud.ordersNone);
}
function updateOrdersUI(peek = true) { ordersOpen(4, peek);
  if (!world) return; const o = ourArmy().orders;
  const kinds = new Set((P.selected === 'all' ? o : [o[P.selected]]).map(x => x && x.kind));
  for (const b of $('orders').querySelectorAll('button[data-order]')) b.classList.toggle('on', kinds.size === 1 && kinds.has(b.dataset.order));
}
function snap() { const s = mySoldier(); return s ? { pos: s.pos.toArray().map(v => +v.toFixed(1)), vel: +s.vel.length().toFixed(2), contact: s.contact && s.contact.kind, grab: s.grab, crawl: !!s.crawl, legs: s.fr.legs, full: s.full, mode: state.mode, paused: state.paused, lock: !!document.pointerLockElement } : null; }

/* ================= sim events -> presentation ================= */
const GATE = makeGate(); let sfxMine = false; // (the event being shown has you in it)
// A longsword's cut lands (blade.js LONG): everything he feels of it grows with how fast the edge was where it struck (e.hard, m/s). The blade stands in the body for a moment, a low blow under the ring of the steel,
// sparks and frost go the way the edge went, and the struck man buckles. One that went deep has the whole of it. The view is not moved: the hands are
function longCut(e, at, by, s, mine) {
  const k = clamp((e.hard - 13) / 35, 0, 1), me = by === mine || s === mine, now = performance.now(), d = V3().fromArray(e.dir).normalize(), v = me ? 1 : 0.6;
  if (by) stickBlade(by, e.e + 0.5, e.deep ? 6 : 3 + 2 * k);
  sfx(Audio.cleave, at, (0.55 + 0.6 * k) * v, k); if (e.deep) { sfx(Audio.whipLand, at, 0.8 * v); addImpact(at); }
  emit(at, d.clone().multiplyScalar(2 + 4 * k), ICE, 0.3, 0.45, Math.round(8 + 18 * k), 2.2); emit(at, d.clone().multiplyScalar(3 + 5 * k), WHITE_HOT, 0.2, 0.22, Math.round(4 + 10 * k), 3); if (e.deep) { frostBurst(at, 24); slashFlash(at, 2); }
  if (s) s.fxStagger = now; if (by === mine) { SWINGS.bites++; if (e.deep) SWINGS.strong++; FX.shake = Math.max(FX.shake, 0.1 + 0.1 * k); if (e.deep) FX.fovKick = Math.max(FX.fovKick, 0.35); }
}
function sfx(fn, pos, vol = 1, ...extra) {
  if (LK.behind) return; // the replay looping behind the end screen is seen, not heard
  camera.getWorldPosition(_cp); const d = _cp.distanceTo(pos); const v = vol * clamp(1 - d / 110, 0, 1) ** 1.6; if (v < 0.015) return; if (!GATE.ask(fn, v, performance.now() / 1000, sfxMine)) return; // (a big fight makes more sounds than can be heard: soundgate.js)
  _cr.set(1, 0, 0).applyQuaternion(camera.quaternion); _v2.subVectors(pos, _cp); const len = _v2.length() || 1; const pan = len > 1.5 ? _v2.dot(_cr) / len : 0;
  Audio.setDist(clamp(d / 110, 0, 1));
  fn(v, pan, ...extra); Audio.setDist(0); // (cleared here too: a sound that was not made, muted or too quiet, has not used it up, and the next one may be your own)
}
// what a push leaves from: only steel has the click of a magnetic boot. A street and the dojo's mats are neither steel nor glass
const footing = map => map === 'dojo' || cityRoom(map) ? 'floor' : map === 'sphere' || map === 'hull' ? map : 'steel';
// where p is, left to right, from the camera (-1 .. 1)
function panOf(p) { camera.getWorldPosition(_cp); _cr.set(1, 0, 0).applyQuaternion(camera.quaternion); _v2.subVectors(p, _cp); const len = _v2.length() || 1; return len > 1.5 ? _v2.dot(_cr) / len : 0; }
let ribbons = 0; const muzzle = V3(), armyColors = new Map(); let lastShot = null; // the pilot's last shot event, for the debug hook
const colorOfArmy = id => { let c = armyColors.get(id); if (!c) { c = new THREE.Color(world.armies[id].color); armyColors.set(id, c); } return c; };
function handleEvents() {
  const live = state.mode === 'play' || state.mode === 'outro'; const mine = (!GH.on && mySoldier()) || NOBODY, events = drainEvents(world); ghostEvents(events);
  if (live && events.length) { const k = CALLOUTS.take(events, { me: mine === NOBODY ? -1 : mine.id, time: world.time, air: mine !== NOBODY && !mine.contact, grav: gravOn(), foe: id => world.soldiers[id] && mine !== NOBODY && world.soldiers[id].army.side !== mine.army.side }); if (k) showCallout(k); }
  if (events.length) OUTS.take(events, world.time);
  if (live && events.length && !LK.play && !state.watching && !state.attract) tally(DB.T, events, world.time, id => world.soldiers[id] ? world.soldiers[id].army.side : -1, mine === NOBODY ? -1 : mine.id, world.tick); // the debrief's count (debrief.js)
  if (LK.rec.on && !LK.play && events.length) { const t0 = performance.now(); recordEvents(LK.rec, events, world); lkCost(t0); } // the rolling record of the battle's last seconds (lastkill.js)
  // a cut that met nobody is called a miss when its blade has stopped sweeping, and not if it met somebody on the way (blade.followCut)
  const cutMet = events.some(e => ((e.type === 'cut' || e.type === 'glance' || e.type === 'guard') && e.by === mine.id) || (e.type === 'clash' && (e.a === mine.id || e.b === mine.id)));
  if (P.missAt) { if (cutMet) P.missAt = 0; else if (world.tick >= P.missAt || world.tick < P.missAt - 60) { if (live && world.tick >= P.missAt) hitLabel('Missed', false, true); P.missAt = 0; } }
  jn.body(state.mode === 'play' && !state.watching && !state.attract && mine !== NOBODY ? mine.pos : null);
  for (const e of events) {
    handEvent(HC, e, mine.id, performance.now() / 1000); // your catch, slip and guard, for the cue by the crosshair (handcue.js)
    sfxMine = mine !== NOBODY && [e.id, e.by, e.hit, e.a, e.b, e.from].includes(mine.id);
    if (e.type === 'sbx' && e.ok) sandboxed(e); if (e.type === 'sbx' && e.op === 'cop' && !e.ok) flashStatus(e.why);
    if (e.type === 'person' && live) personEvent(e, camera.position); if (e.type === 'robot' && live) robotEvent(e, camera.position); if (e.type === 'gorilla' && live) { const m = mySoldier(), t = gorillaEvent(e, camera.position, m ? m.id : -1); if (t) flashStatus(t); } if (e.type === 'splash' && live) riverEvent(e, camera.position); if (e.type === 'police' && live) policeEvent(e); if (e.type === 'seat' && live && e.id === mine.id) { if (e.what === 'sit') sitView(mine); else P.sit = null; } if (e.type === 'game' && live) gameEvent(e, mySide()); if (e.type === 'car' && live && world.car) { const m = mySoldier(); driveEvent(e, m ? Math.max(0, 1 - m.pos.distanceTo(world.car.pos) / 60) : 0); }
    if (e.type === 'chase' && live && !(e.what === 'shock' && !world.chase && e.id !== mine.id)) { chaseEvent(e, world.chase && world.chase.men ? mine.id : null); if (e.what === 'jail' && e.put && mine !== NOBODY && isHeld(world, myPilot)) { P.bodyQ.setFromAxisAngle(Y_AXIS, Math.PI); freshView(mine); } } // (one who begins in the cell looks at its gate; thrown in, he looks where he looked)
    switch (e.type) {
      // your own beam leaves the muzzle of the gun you see, wherever the view model holds it: at the side, or in the middle between the knees of a frozen-leg shield
      case 'shot': {
        const shooter = world.soldiers[e.id], from = V3().fromArray(e.from), to = V3().fromArray(e.to), col = colorOfArmy(e.army);
        const own = shooter === mine && state.mode === 'play';
        const mg = e.weapon === 'mg'; const sg = e.weapon === 'shotgun'; const sgLead = !sg || !shooter || performance.now() - (shooter.fxSg || 0) > 80; if (sg && sgLead && shooter) shooter.fxSg = performance.now(); // (nine pellets of one pull: one sound, one flash)
        const rifle = e.weapon === 'm24', beam = mg ? (a, b) => addMgBeam(addBeam, a, b) : sg ? (a, b) => addBeam(a, b, SHOTGUN_BEAM, 0.12, 0.35) : rifle ? (REEL.on && state.attract ? reelRifleBeam : addRifleBeam) : addBeam; // the M24's beam is its own: thin, slow to fade, one colour whoever fired, and it goes on through every frozen suit in its way
        const lines = SET.shotLines || (REEL.on && state.attract); // Shot lines off (the default): no line of light from gun to target, for anyone's shot; the flash and the impact stay. The title's showreel keeps its own
        if (!lines && !sg) {}
        else if (mg) beam(from, to);
        else if (own && !e.back) { if (vmGun.visible && !TP.on) { vmLamp.updateWorldMatrix(true, false); vmLamp.getWorldPosition(muzzle); } else if (TP.on) muzzle.copy(gunPlace(shooter) || from); else muzzle.set(P.scopeK > SCOPE.ring ? 0 : 0.25 * mainHand(shooter), -0.18, -0.5).applyQuaternion(camera.quaternion).add(camera.position); beam(muzzle, to, col); if (vmGun.visible && beams.length) beams[beams.length - 1].own = true; } // (one sent back leaves the blade, not the gun)
        else beam(from, to, col);
        _v.subVectors(to, from).normalize(); if (!e.back && !mg && shooter) shooter.fxAim = { t: performance.now(), d: _v.clone() }; { if (sgLead) { const own2 = own && !e.back && !mg; if (own2 && vmGun.visible && !TP.on) vmFlare(sg ? SHOTGUN_BEAM : rifle ? RIFLE_BEAM : col, sg ? 1.9 : rifle ? 1.5 : 1); else if (!e.back) fx.muzzle(own2 && !TP.on ? muzzle : _gv.copy(!mg && gunPlace(shooter) || from).addScaledVector(_v, mg ? 3.5 : 0.55), _v, sg ? SHOTGUN_BEAM : mg ? MG_COLOR : rifle ? RIFLE_BEAM : col, sg ? 1.9 : rifle ? 1.6 : mg ? 1.2 : 1, own2); } }
        // where it lands on the room: the face it met, found from the rules' own geometry
        if (e.hit < 0 && !e.back && _cp.distanceTo(to) < 130) { const near = nearestSurface(to, _gd, 1.5); if (near && near.d < 0.6) fx.wall(to, _gd, mg ? MG_COLOR : rifle ? RIFLE_BEAM : col, rifle ? 1.7 : mg ? 0.7 : 1); }
        if (rifle && e.through) for (const id of e.through) { const f = world.soldiers[id]; if (f) { emit(f.pos, _v.clone().multiplyScalar(5), ICE, 0.3, 0.45, 14, 2.2); frostBurst(f.pos, 8); } }
        if (sgLead) { const gHeat = mg && shooter ? (gunOf(world, shooter)?.heat || 0) : 0; if (mg) sfx(Audio.mg, from, own ? 1 : 0.8, gHeat); else sfx(sg ? Audio.shotgun : rifle ? Audio.rifle : e.weapon === 'pistol' ? Audio.pop : Audio.zap, from, own ? 1 : 0.8); }
        if (e.hit >= 0) { addImpact(to); if (mg) sfx(Audio.mgHit, to, own ? 1 : 0.7); }
        if (own) {
          lastShot = e; if (mg) mgKick();
          if (!e.back && !mg && sgLead) { mover.shot(sg ? 'shotgun' : rifle ? 'm24' : e.weapon === 'pistol' ? 'pistol' : 'gun'); if (!SET.motion) vmGun.position.z = rifle ? -0.36 : -0.47; vmLamp.material.color.set(3, 4, 5); setTimeout(() => vmLamp.material.color.set(0.6, 1.4, 2.0), 60); } if (sgLead) FX.shake = Math.max(FX.shake, sg ? 0.65 : rifle ? 0.55 : mg ? 0.07 : 0.15);
          if (rifle) { P.boltT = performance.now(); Audio.bolt(0.8, 0, gunGap(world, 'm24') / gunGap(null, 'm24')); if (e.through && e.through.length && e.hit >= 0) log(say(WORDS.arm.through, { n: e.through.length }), 'ours'); }
          if (isTouch) { try { navigator.vibrate && navigator.vibrate(8); } catch (err) { } }
          if (e.hit >= 0) { $('cross').classList.add('hit'); setTimeout(() => $('cross').classList.remove('hit'), 120); const tgt = world.soldiers[e.hit];
            hitLabel(tgt.orb ? 'Target lit' : e.guarded ? 'Blocked' : e.absorbed ? 'Absorbed' : e.full ? (tgt.army === mine.army ? 'Friendly frozen' : 'Frozen') : e.part, e.full && !e.absorbed); }
        }
        break;
      }
      // a grenade leaves a hand, comes back off the room, and bursts: the shell of ice light is the rules' own reach (e.r)
      // the machine gun: taking it, its crate, and its jam
      case 'mount': { const who = world.soldiers[e.id], g = world.guns && world.guns[e.gun]; if (g) sfx(Audio.bolt, g.muzzle, who === mine ? 0.9 : 0.5);
        if (live && who === mine) { log(WORDS.arm.mg.on, 'ours'); FX.shake = Math.max(FX.shake, 0.12); } else if (live && who && mine && who.army !== mine.army) log(say(WORDS.arm.mg.theirs, { who: label(who) }), 'enemy'); break; }
      case 'dismount': if (live && world.soldiers[e.id] === mine) { Audio.click(); log(e.why === 'out' ? WORDS.arm.mg.out : WORDS.arm.mg.off, e.why === 'out' ? 'enemy' : ''); } break;
      case 'resupply': if (live && world.soldiers[e.id] === mine) { Audio.chime(); log(say(WORDS.arm.mg.resupply, { n: e.n }), 'ours'); } break;
      case 'jam': { const g = world.guns && world.guns[e.gun]; if (g) sfx(Audio.jam, g.muzzle, world.soldiers[e.id] === mine ? 1 : 0.7); if (live && world.soldiers[e.id] === mine) { hitLabel(WORDS.arm.mg.jamLabel, false, true, 900); log(WORDS.arm.mg.jam, 'enemy'); } break; }
      case 'grenade': { const s = world.soldiers[e.id]; s.fxNade = performance.now(); s.fxNadeSoft = !!e.soft; sfx(Audio.lob, s.pos, s === mine ? 0.9 : 0.6); if (s === mine && live && P.nadeBack != null) P.nadeBack = 0; if (s === mine && live) { mover.shot('grenade'); log(say(WORDS.arm.thrown, { n: s.grenades || 0 }), 'ours'); } break; }
      case 'bounce': { const at = V3().fromArray(e.at); emit(at, V3(), ICE, 0.28, 0.3, 10, 2.5); sfx(Audio.nadeBounce, at, 0.85); break; }
      case 'burst': { const at = V3().fromArray(e.at); addBurst(at, e.r); sfx(Audio.iceBurst, at, 1.2);
        if (mine !== NOBODY && live) { const d = mine.pos.distanceTo(at); if (d < e.r * 3) FX.shake = Math.max(FX.shake, d < e.r ? 0.9 : 0.35); if (e.by === mine.id && state.mode === 'play') hitLabel(say(WORDS.arm.burst, { n: e.hit.filter(id => id !== mine.id).length }), e.hit.length > 1); }
        break; }
      // mines: a click where one is laid, and the feed's line for your own. Its burst is a 'burst' event of its own (the rules' grenade.blast), drawn and heard above
      case 'mineLaid': { const at = V3().fromArray(e.at), s = world.soldiers[e.id]; sfx(Audio.mineLay, at, s === mine ? 0.9 : 0.45); if (live && s === mine) log(say(WORDS.arm.mines.laid, { n: s.mines || 0 }), 'ours'); break; }
      case 'mineGone': if (live && mine !== NOBODY && e.owner === mine.id) { if (e.by === mine.id && e.how === 'signal') log(WORDS.arm.mines.off, 'ours'); else log(WORDS.arm.mines.lost, ''); } break;
      case 'freeze': {
        const s = world.soldiers[e.id], at = V3().fromArray(e.at);
        frostBurst(at.addScaledVector(s.up, e.part === 'head' ? 0.8 : e.part === 'legs' ? -0.5 : 0.25), e.full ? 40 : 14);
        sfx(gravOn() ? Audio.hurt : Audio.freeze, s.pos, 1, e.full); // under gravity a hit is a blow, not ice
        if (s === mine && live) onPlayerHit(e.part, e.full, e.by >= 0 ? world.soldiers[e.by] : null);
        if (live && !state.watching) { if (s === mine) (LT.on || jn.frozen()); else if (mine !== NOBODY && e.by === mine.id && s.army.side !== mine.army.side) (LT.on || jn.freeze()); }
        break;
      }
      case 'absorb': { const s = world.soldiers[e.id]; emit(s.pos.clone().addScaledVector(s.up, e.part === 'legs' ? -0.5 : 0.3), V3(), ICE, 0.2, 0.3, 5, 1.5); if (s === mine) { FX.shake = Math.max(FX.shake, 0.2); hitLabel(e.spawn ? 'Spawn grace' : 'Shield', false, true); } break; }
      case 'out': {
        const s = world.soldiers[e.id], by = e.by >= 0 ? world.soldiers[e.by] : null;
        const fell = gravOn() && !by && e.full && downedBy.get(s.id) === world.tick; // a landing put it down: say what it hit
        const cls = s.army.side === mySide() ? 'enemy' : 'ours', who = s === mine ? 'you' : label(s), why = OUTS.causeOf(s.id); // one line an Out, saying what did it (juice.js createOutCauses)
        if (live && fell) killLog(tookDown(downedAt.get(s.id), who), cls);
        else if (live && gravOn() && why === 'cut') killLog(WORDS.kill.put({ by: by === mine ? 'you' : label(by), who }), cls);
        else if (live) killLog(`${s === mine ? 'You' : label(s)} ${e.full ? 'frozen' : 'disabled'} by ${by === mine ? 'you' : by === s ? 'themself' : label(by)}`, s.army.side === mySide() ? 'enemy' : 'ours');
        renderToons(); break;
      }
      case 'swing': { const s = world.soldiers[e.id]; sfx(Audio.handCatch, s.pos, s === mine ? 0.9 : 0.5); if (s === mine) { FX.fovKick = Math.max(FX.fovKick, 0.5);  } break; }
      // a knock, and that is all: the view stays yours, whatever the body is doing
      case 'slam': { const s = world.soldiers[e.id]; sfx(Audio.slam, s.pos, s === mine ? 1 : 0.7); emit(s.pos, V3(), ICE, 0.25, 0.3, 10, 2.5); if (s === mine) { FX.knock = clamp(e.speed / 14, 0.4, 1); const h = $('hitflash'); h.style.opacity = 0.5; setTimeout(() => { h.style.opacity = 0; }, 80); log('Held on too long', 'enemy'); if (isTouch) { try { navigator.vibrate && navigator.vibrate(35); } catch (err) { } } } break; }
      case 'slip': { const s = world.soldiers[e.id]; if (s) sfx(Audio.slip, s.pos, s === mine ? 0.85 : 0.35); if (s === mine) flashStatus(WORDS.hud.grip.slip); break; }
      // a room with gravity: a landing that was too fast, a rope shot that caught nothing, a rope that broke. Yours get a flash and a word by the crosshair
      // the landing roll: drawn from here on a mirror (rollpose.js), and heard
      case 'roll': { const s = world.soldiers[e.id]; if (e.out != null) { s.fxRoll = world.tick; if (s === mine) Audio.whoosh(0.45); else sfx(Audio.bump, s.pos, 0.4); } break; }
      case 'slide': { const s = world.soldiers[e.id]; if (s === mine) Audio.whoosh(0.4); else sfx(Audio.bump, s.pos, 0.3); break; }
      case 'dive': { const s = world.soldiers[e.id]; if (s === mine) Audio.whoosh(0.5); else sfx(Audio.bump, s.pos, 0.35); break; }
      case 'impact': { const s = world.soldiers[e.id], hurt = IMPACT_TIERS.indexOf(e.tier); if (hurt > 0) s.fxStagger = performance.now(); /* a stumble, drawn */ if (e.tier === 'full') { downedBy.set(s.id, world.tick); downedAt.set(s.id, s.contact ? gravSurfaceKey(s.contact.kind, s.contact.star, s.contact.n.y) : null); } sfx(Audio.slam, s.pos, s === mine ? 1 : 0.6); emit(s.pos, V3(), ICE, 0.25, 0.3, 6 + hurt * 4, 2.5);
        if (live && s === mine) { FX.shake = Math.max(FX.shake, 0.2 + hurt * 0.15); if (hurt > 0) FX.knock = clamp(e.speed / 28, 0.4, 1); hitFlash(hurt > 0 ? 0.45 + hurt * 0.18 : 0.25, 140 + hurt * 60); hitLabel(gravImpact(e), hurt === 3, hurt < 3, 900 + hurt * 200); } break; }
      case 'linemiss': if (live && world.soldiers[e.id] === mine) { Audio.lineMiss(0.85, 0); hitLabel(WORDS.grav.miss, false, true, 600); } break;
      case 'ropebreak': { const s = world.soldiers[e.id]; sfx(Audio.ropeCut, s.pos, s === mine ? 1 : 0.6); if (live && s === mine) { FX.shake = Math.max(FX.shake, 0.3); hitFlash(0.4, 120); hitLabel(WORDS.grav.broke, false, true, 900); } break; }
      case 'line': { const s = world.soldiers[e.id], at = _v.fromArray(e.at); (s.fxLine || (s.fxLine = [-1e9, -1e9]))[e.side > 0 ? 0 : 1] = performance.now(); if (s === mine) FX.vmPullT = performance.now(); if (s !== mine || !state.online) sfx(Audio.lineFire, s.pos, s === mine ? 1 : 0.6); sfx(Audio.lineLatch, at, s === mine ? 0.9 : 0.45, world.map === 'sphere' ? 'sphere' : 'steel'); emit(at, V3(), ICE, 0.2, 0.25, 6, 1.2); break; }
      case 'lineoff': { const s = world.soldiers[e.id]; if (s !== mine || !state.online || performance.now() / 1000 - P.lineOffT > 1) sfx(Audio.lineOff, s.pos, s === mine ? 0.8 : 0.5); break; }
      case 'ropecut': { const s = world.soldiers[e.id], by = world.soldiers[e.by], at = V3().fromArray(e.at); sfx(Audio.ropeCut, at, s === mine || by === mine ? 1 : 0.6); emit(at, V3(), ICE, 0.3, 0.35, 12, 3.5); if (live) { if (by === mine) log(s === mine ? 'You cut your own rope.' : `You cut ${label(s)}'s rope.`, 'gold'); else if (s === mine) log(`${label(by)} cut your rope.`, 'enemy'); } break; }
      case 'snag': { const s = world.soldiers[e.id], at = V3().fromArray(e.at); sfx(Audio.snag, at, s === mine ? 1 : 0.6); emit(at, V3(), ICE, 0.2, 0.25, 5, 1.2); if (live && s === mine) log('A sword caught on your rope', 'gold'); break; }
      // the whip is a tell: loud, and heard by everyone near, as far as a shot
      case 'whip': { const s = world.soldiers[e.id]; sfx(Audio.whip, s.pos, 1); if (s === mine) { FX.fovKick = Math.max(FX.fovKick, 0.6); log(say(WORDS.feed.whip), 'gold'); } break; }
      case 'kick': { const s = world.soldiers[e.id], hit = e.off >= 0, own = s === mine; s.fxK = { t: performance.now(), feet: e.feet, dir: e.dir, pre: false }; if (hit || e.wall) sfx(Audio.thud, s.pos, own || world.soldiers[e.off] === mine ? 0.8 + 0.4 * e.feet : 0.6); else if (own) Audio.whoosh(0.35); if (own && (hit || e.wall)) { FX.fovKick = 0.4 + 0.3 * e.feet; FX.shake = Math.max(FX.shake, 0.2 * e.feet); } break; } // the legs' blow (windup.js)
      case 'push': { const s = world.soldiers[e.id]; if (e.off != null && world.soldiers[e.off]) { const d = _v.subVectors(world.soldiers[e.off].pos, s.pos).normalize(); s.fxK = { t: performance.now(), feet: e.speed >= 10 ? 2 : 1, dir: [d.x, d.y, d.z], pre: true }; } if (e.kick || e.off != null) { s.fxKick = performance.now(); s.fxKickO = e.off != null ? world.soldiers[e.off] : null; } else s.fxPush = performance.now(); const jump = !e.kick && e.off == null && runsHere(); sfx(Audio.pushOff, s.pos, (s === mine ? 0.9 * (0.7 + e.speed / PUSH_MAX * 0.5) : 0.5) * (jump ? 0.5 : 1), footing(world.map)); if (s === mine && !jump) FX.fovKick = 0.5 + e.speed / PUSH_MAX; break; } /* (a person's jump: no jolt of the view) */
      case 'bump': { const s = world.soldiers[e.id]; if (e.caught && runsHere() && s.contact && s.contact.n.y >= GRAV.footing) { sfx(Audio.thud, s.pos, clamp(e.speed / 9, 0.25, 1.3) * (s === mine ? 1 : 0.6)); if (e.speed > 9) sfx(Audio.bump, s.pos, Math.min(1, (e.speed - 9) / 14)); break; } /* (a landing on legs: by its force) */ sfx(e.blade ? Audio.clink : Audio.bump, s.pos, Math.min(1, e.speed / 8)); /* (blade: the sword stuck in him met something) */ if (s === mine) FX.shake = Math.max(FX.shake, bumpShake(e.speed, !!world.gravity)); break; }
      case 'corner': setCornerLit(1 - e.side, e.i, e.on); if (e.loud && live && e.side === mySide()) { Audio.chime(e.i); frostBurst(V3().fromArray(e.at).setZ(e.at[2] - Math.sign(e.at[2]) * 0.5), 20); } break;
      case 'armed': if (e.armed && live && e.side === mySide()) Audio.chime(5); break;
      case 'log': if (live && (e.side == null || e.side === mySide()) && (e.pilot == null || e.pilot === myPilot)) log(e.text, e.cls); break;
      case 'order': if (live && e.side === mySide()) { if (e.pilot === myPilot) Audio.radio(3); renderToons(); updateOrdersUI(e.pilot === myPilot); } break;
      // a sign (sim/signs.js): the body shows it and a light in its colour says what (render.js addSign). For you only by what you see: no words, no sound
      // no sign behind the menu, its showreel included (the owner, 2026-12-21: "make it stop")
      case 'sign': { const s = world.soldiers[e.id]; if (!s || state.attract) break; const at = id => id >= 0 ? world.soldiers[id] : null;
        addSign(s, e.kind, { to: at(e.to), at: at(e.at), star: e.star >= 0 ? world.stars[e.star] : null, gate: e.kind === 'gate' ? V3(0, 0, enemyGateZ(e.side)) : null, marks: marked(s.army, e.which, s), mine: !!mine && e.to === mine.id, own: s === mine && !state.watching, tint: colorOfArmy(world.armies.indexOf(s.army)) }); break; }
      case 'brace': if (e.on && world.soldiers[e.id] === mine) sfx(Audio.handCatch, mine.pos, 0.35); break; // the brace draft: the second hand closes on the weapon, softly
      case 'deny': if (live && e.pilot === myPilot) flashStatus(e.why); break;
      case 'arms': if (live && e.pilot === myPilot) log(say(WORDS.arm.now, { carry: LOADOUTS[e.arms].name }), 'gold'); break;
      case 'armsNext': if (live && e.pilot === myPilot) log(say(WORDS.arm.next, { carry: LOADOUTS[e.arms].name })); break;
      case 'takeover': if (e.pilot === myPilot) onTakeover(world.soldiers[e.to]); break;
      case 'slash': {
        const s = world.soldiers[e.id];
        if (e.act === 'flag') { s.fxFlag = performance.now(); sfx(Audio.bump, s.pos, s === mine ? 1 : 0.8); if (s === mine) FX.shake = Math.max(FX.shake, 0.18); break; } // the flag's pole: a heavy swing, no blade's swish, and no "Missed" (its strike lands at once or not at all)
        sfx(Audio.slash, s.pos, e.heavy ? 1.3 : s === mine ? 1 : 0.75, e.claw, e.heavy ? -3 : e.chain || 0); if (e.heavy && s === mine) FX.fovKick = Math.max(FX.fovKick, 0.5); // (both hands: lower and louder)
        // a chained swing is pitched above the one before it
        if (e.arc) { airOn(s); if (s === mine) { FX.shake = Math.max(FX.shake, 0.08); SWINGS.swings++; if (e.chain) SWINGS.chains++; } break; } // the real swing (an experiment): the blade is drawn where the rules sweep it, so no swipe is played over it, and nothing has landed or missed yet
        s.fxSlash = performance.now();
        if (s === mine) { P.slashT = s.fxSlash; FX.shake = Math.max(FX.shake, 0.12); P.missAt = e.hit < 0 && !e.ropes && !cutMet ? world.tick + (e.claw ? 0 : BLADE.sweep + 1) : 0; }
        break;
      }
      case 'cut': {
        const at = V3().fromArray(e.at), by = world.soldiers[e.by], s = world.soldiers[e.id];
        emit(at, V3(), WHITE_HOT, 0.12, 0.1, 4, 2); slashFlash(at, 0); // a few short sparks where it bit, and the small mark that says it landed
        if (by === mine || s === mine || (state.watching && (e.by === V.id || e.id === V.id))) FX.pauseUntil = performance.now() + HITPAUSE; if (by === mine) FX.vmKickT = performance.now(); // the camera holds for a couple of frames (the sim does not)
        if (e.whip || e.perfect) sfx(Audio.whipLand, at, 1);
        if (e.heavy) { sfx(Audio.thud, at, e.perfect ? 1.4 : 0.9); if (by === mine || s === mine) { FX.shake = Math.max(FX.shake, e.perfect ? 0.7 : 0.35); if (e.perfect) FX.pauseUntil = performance.now() + HITPAUSE * 2; } if (e.perfect) { frostBurst(at, 30); slashFlash(at, 2); } }
        if (e.act === 'flag') sfx(Audio.bump, at, 1.2); // (the pole: a knock, as heavy as it looks)
        if (by === mine) { if (e.own && live) hitLabel(WORDS.hit.own, s.full && e.froze); if (e.act === 'flag') hitLabel(e.froze ? `Flag · ${e.part}` : 'Flag · absorbed', s.full && e.froze); /* a sword's cut has no word over the fight: the mark and the sound say it */ if (isTouch) { try { navigator.vibrate && navigator.vibrate(e.froze ? 25 : 10); } catch (err) { } } }
        if (s === mine && !e.froze) FX.shake = Math.max(FX.shake, 0.5);
        // the real swing (an experiment): a cut that bit is felt more than one that glanced off, and one in the whip's band more again
        if (e.dir) longCut(e, at, by, s, mine); else if (e.speed != null) { sfx(Audio.clink, at, e.whip ? 1.1 : 0.55); if (e.whip) addImpact(at); if (by === mine) { SWINGS.bites++; if (e.whip) SWINGS.strong++; FX.shake = Math.max(FX.shake, e.whip ? 0.4 : 0.16); if (e.whip) FX.fovKick = Math.max(FX.fovKick, 0.5); } }
        break;
      }
      // a hit too slow to bite: a dull spark and a knock, and it only shoves
      case 'glance': {
        const at = V3().fromArray(e.at);
        emit(at, V3(), DULL, 0.22, 0.25, 6, 1.2); slashFlash(at, 1); sfx(Audio.glance, at, 0.75); // (an edge that slid off: thin metallic scrape)
        if (world.soldiers[e.by] === mine) SWINGS.glances++;
        if (world.soldiers[e.by] && world.crouch) { const by = world.soldiers[e.by]; by.fxClash = performance.now(); const b = throwBack(by, world.tick, world.soldiers[e.id]); if (live && by === mine) { FX.vmKickT = by.fxClash; FX.shake = Math.max(FX.shake, 0.3 * b); } }
        if (live && world.soldiers[e.by] === mine) hitLabel(world.crouch ? WORDS.hit.slow : WORDS.hit.glanced, false, true); else if (live && world.soldiers[e.id] === mine) FX.shake = Math.max(FX.shake, 0.15);
        break;
      }
      // a blade that struck something hard (touch.js): a wall or a star, or a sword held loosely, which is knocked aside. It rings, sparks fly the way it was thrown, and off a wall the blade springs back
      case 'clang': {
        const at = V3().fromArray(e.at), n = V3().fromArray(e.n), by = world.soldiers[e.by], o = world.soldiers[e.id], now = performance.now(), k = clamp(e.p / 60, 0.5, 1), mark = by === mine || o === mine ? 1 : 0.6;
        sfx(Audio.clink, at, (0.7 + 0.6 * k) * mark); emit(at, n.clone().multiplyScalar(4 * k), WHITE_HOT, 0.3, 0.32, Math.round(10 + 14 * k), 3); emit(at, n.multiplyScalar(1.5), DULL, 0.24, 0.4, 6, 1.4); slashFlash(at, 2);
        if (e.what === 'sword') { if (o) { o.fxKnock = now - 450; o.fxClash = now; o.fxHard = k; } } else { sfx(Audio.thud, at, 0.7 * k * mark); if (by) { by.fxClash = now; throwBack(by, world.tick); } }
        if (live && by === mine) { FX.vmKickT = now; FX.shake = Math.max(FX.shake, e.what === 'sword' ? 0.2 : 0.2 + 0.25 * k); if (isTouch) { try { navigator.vibrate && navigator.vibrate(20); } catch (err) { } } } else if (live && o === mine) { FX.vmKickT = now; FX.shake = Math.max(FX.shake, 0.4); hitLabel(WORDS.hit.struck, false, true); }
        break;
      }
      case 'throw': {
        const s = world.soldiers[e.id]; s.fxThrow = performance.now(); sfx(Audio.slash, s.pos, s === mine ? 1 : 0.7);
        if (s === mine) { P.throwT = s.fxThrow; FX.fovKick = Math.max(FX.fovKick, 0.4); log('Sword thrown', 'gold'); }
        break;
      }
      // a change of magazine (ammo.js), a sound at each of its moments: the hand on the catch, the old one out (dropped, it is drawn floating off from the weapon), the new one home, ready
      case 'reload': { const s = world.soldiers[e.id]; if (s) sfx(e.weapon === 'shotgun' ? Audio.sgOpen : Audio.tick, s.pos, s === mine ? (e.weapon === 'shotgun' ? 0.9 : 0.5) : 0.25); break; }
      case 'magout': { const s = world.soldiers[e.id]; if (s) { sfx(e.weapon === 'shotgun' ? Audio.sgOpen : Audio.magOut, s.pos, s === mine ? 0.9 : 0.4); if (e.drop) magLeft(s, e.weapon, e.n, e.l, s === mine && !freecam && !state.watching); } break; }
      case 'magin': { const s = world.soldiers[e.id]; if (s) { sfx(e.weapon === 'shotgun' ? Audio.sgShell : Audio.magIn, s.pos, s === mine ? 1 : 0.45); if (s === mine && live) FX.shake = Math.max(FX.shake, 0.12); } break; }
      case 'loaded': { const s = world.soldiers[e.id]; if (s) sfx(e.weapon === 'shotgun' ? Audio.sgClose : Audio.magReady, s.pos, s === mine ? 0.9 : 0.35); break; }
      case 'top': { const s = world.soldiers[e.id]; if (s === mine && live) Audio.tick(); break; }
      case 'busy': { const s = world.soldiers[e.id]; if (s === mine && live) { Audio.click(); hitLabel(WORDS.arm.busy, false, true, 900); } break; }
      case 'dry': { const s = world.soldiers[e.id]; if (s === mine && live) { Audio.dryFire(e.weapon, 0.9, 0); hitLabel(roundsOf(s, e.weapon) ? WORDS.arm.ammo.dry : WORDS.arm.ammo.out, false, true, 900); } break; }
      case 'loot': case 'pickup': if (e.mag) { const s = world.soldiers[e.id]; const me = s === mine && live && !freecam && !state.watching; sfx(Audio.magOut, V3().fromArray(e.at), s === mine ? 0.8 : 0.35); addTake(e.mag + 'mag', e.at, s, me, e.n); if (me) vmTakeAt(e.at); if (live && s === mine) log(say(WORDS.arm.ammo.took, { n: e.n }), 'gold'); break; }
        if (e.weapon) { // a weapon taken (loose.js): out of the air, or off a frozen body held. It flies to the hand with a flash; yours, your free glove reaches for it
        const s = world.soldiers[e.id], me = s === mine && live && !freecam && !state.watching; addTake(e.weapon, e.at, s, me); if (me) vmTakeAt(e.at);
        sfx(Audio.handCatch, V3().fromArray(e.at), s === mine ? 0.9 : 0.5); sfx(Audio.clink, V3().fromArray(e.at), s === mine ? 0.7 : 0.35);
        if (live && s === mine && WORDS.arm.took[e.weapon]) log(WORDS.arm.took[e.weapon], 'gold');
        break;
      } else {
        const at = V3().fromArray(e.at), s = world.soldiers[e.id], d = world.soldiers[e.from]; emit(at, V3(), ICE, 0.25, 0.35, 8, 1.6); sfx(Audio.clink, at, s === mine ? 1 : 0.5);
        if (s === mine) log('You took a sword', 'gold');
        else if (d && d === mine) log('Your sword was taken', 'gold');
        break;
      }
      case 'bladehit': { const at = V3().fromArray(e.at); frostBurst(at, 30); sfx(gravOn() ? Audio.hurt : Audio.shatter, at, 1); if (world.soldiers[e.by] === mine) hitLabel(e.froze ? `Sword · ${e.part}` : 'Sword · absorbed', e.froze && world.soldiers[e.id].full); else if (live && world.soldiers[e.id] === mine && e.stuck && e.part === 'legs' && !mine.full) log('A sword is in your legs', 'enemy'); break; }
      // a blade in the way: sparks where it met, and a ring. In the guard's first moment it is brighter and louder, and both of them are told
      case 'guard': { const at = V3().fromArray(e.at), s = world.soldiers[e.id], by = world.soldiers[e.by]; sfx(e.keen ? Audio.parry : Audio.clink, at, e.keen ? 1.25 : 0.9); emit(at, V3(), e.keen ? WHITE_HOT : ICE, e.keen ? 0.5 : 0.3, 0.4, e.keen ? 26 : 12, e.keen ? 4 : 2.4); emit(at, V3(), WHITE_HOT, 0.22, 0.18, 10, 5); if (e.keen) addImpact(at);
        if (s) { s.fxGuard = performance.now(); s.fxKnock = e.keen || e.held ? 0 : s.fxGuard; } if (e.held) { sfx(Audio.clink, at, 1.3); emit(at, V3(), WHITE_HOT, 0.4, 0.3, 18, 4.5); } // the blade and the arm behind it are knocked back (render.js: the body, the view model)
        if (by && e.kind === 'cut') { const b = throwBack(by, world.tick, s); by.fxClash = performance.now(); if (live && by === mine) { FX.vmKickT = by.fxClash; FX.shake = Math.max(FX.shake, 0.35 * b); } }
        if (live && s === mine) { FX.shake = Math.max(FX.shake, e.keen || e.held ? 0.22 : 0.45); hitLabel(e.held && !e.keen ? 'Held' : !e.keen ? 'Knocked aside' : e.kind === 'shot' ? 'Sent back' : e.kind === 'cut' ? 'Parried' : 'Blocked', e.keen); if (!e.keen && !e.held) FX.vmKickT = performance.now(); }
        else if (live && by === mine && e.kind === 'shot') { if (e.keen) hitLabel('Sent back at you', false, true); } // (a plain block was named when the shot was drawn)
        else if (live && by === mine && e.kind !== 'shot') { hitLabel(e.keen && e.kind === 'cut' ? 'Parried: staggered' : 'Blocked', false, true); if (e.keen && e.kind === 'cut') FX.shake = Math.max(FX.shake, 0.35); }
        break; }
      case 'clash': { const at = V3().fromArray(e.at), now = performance.now(); for (const id of [e.a, e.b]) if (world.soldiers[id]) { world.soldiers[id].fxClash = now; if (e.won !== id) throwBack(world.soldiers[id], world.tick, world.soldiers[id === e.a ? e.b : e.a]); } if (world.soldiers[e.a] === mine || world.soldiers[e.b] === mine) FX.vmKickT = now; sfx(Audio.clash, at, 1.15); emit(at, V3(), WHITE_HOT, 0.45, 0.4, 20, 3.6); slashFlash(at, 2); if (mine && (e.a === mine.id || e.b === mine.id)) { SWINGS.clashes++; if (e.won === mine.id) SWINGS.won++; } if (live && (world.soldiers[e.a] === mine || world.soldiers[e.b] === mine)) { FX.shake = Math.max(FX.shake, 0.3); hitLabel('Clash', false, true); } break; }
      case 'catch': { const at = V3().fromArray(e.at), s = world.soldiers[e.id]; sfx(Audio.clink, at, 1); emit(at, V3(), ICE, 0.25, 0.35, 10, 1.8); if (live && s === mine) log(e.keep ? 'You caught the sword' : 'Sword knocked aside', 'gold'); else if (live && world.soldiers[e.by] === mine) hitLabel('Sword · caught', false); break; }
      case 'stick': { const at = V3().fromArray(e.at); sfx(Audio.clink, at, 0.9); emit(at, V3(), ICE, 0.3, 0.4, 10, 2); break; }
      case 'respawn': {
        const s = world.soldiers[e.id]; frostBurst(s.pos.clone(), 24);
        if (s === mine) { faceRoom(); P.pitch = 0; P.tucked = false; P.charge = null; $('frozenbanner').hidden = true; FX.fovKick = 1.2; Audio.whoosh(0.6); if (!world.games) log(s.zombie ? 'Out of a vent again' : 'Back at your gate', 'ours'); }
        break;
      }
      case 'thaw': if (world.soldiers[e.id] === mine) { log(e.part === 'arms' ? WORDS.crate.thawed : 'Legs thawed', 'ours'); Audio.chime(1); } break;
      // the weapons crate: a loadout out of it (cratepick.js). Yours: a chime, its name over the crosshair and a line; anyone's: the sound of the gun going on, at the crate
      case 'rearm': { const s = world.soldiers[e.id]; if (!s) break; if (live && s === mine) { Audio.chime(4); hitLabel(WORDS.crate.took, true, true, 900); log(WORDS.crate.took, 'ours'); P.armsAt = null; } else sfx(Audio.bolt, s.pos, 0.5); break; }
      case 'revive': {
        const s = world.soldiers[e.id], by = world.soldiers[e.by]; frostBurst(s.pos.clone(), 30); if (live && (s === mine || by === mine)) Audio.chime(3);
        if (s === mine) { log(`${label(by)} thawed you`, 'ours'); $('frozenbanner').hidden = true; } else if (by === mine) log(`You thawed ${label(s)}`, 'gold');
        break;
      }
      case 'hold': if (world.soldiers[e.id] === mine) log(say(WORDS.hud.grip.took, { who: label(world.soldiers[e.body]) }), 'ours'); break; // held yourself: the held bar says it, and nothing else does
      case 'flag': {
        const s = e.by >= 0 ? world.soldiers[e.by] : null, ours = e.side === mySide();
        if (e.what === 'captured') { Audio.fanfare(!ours); frostBurst(world.flags[mySide()].home.clone(), 40); }
        else if (e.what === 'taken') { Audio.chime(ours ? 0 : 4); if (s === mine) log(say(WORDS.hud.flagTaken), 'gold'); }
        else if (e.what === 'returned' && e.by >= 0) Audio.chime(2);
        else if (e.what === 'thrown') { s.fxThrow = performance.now(); sfx(Audio.slash, s.pos, 0.8); if (s === mine) P.throwT = s.fxThrow; }
        break;
      }
      case 'flagbump': { const f = world.flags[e.side]; sfx(Audio.bump, f.pos, Math.min(0.8, e.speed / 8)); break; }
      case 'wave': {
        if (!live) break;
        if (e.phase === 'start') { waveBanner(`Wave ${e.n}`, `${e.count} out of the vents`, ''); Audio.horn(); }
        else waveBanner(`Wave ${e.n} cleared`, mySide() === 0 ? 'everyone thaws · swords restocked' : 'regroup in the vents', 'good');
        break;
      }
      case 'vent': { const at = V3().fromArray(e.at), n = V3().fromArray(e.n); emit(at.clone().addScaledVector(n, 1), n.clone().multiplyScalar(3), new THREE.Color(0.8, 1.9, 0.4), 0.6, 0.9, e.brute ? 40 : 20, 1.8); sfx(Audio.growl, at, e.brute ? 1 : 0.7); break; }
      case 'shatter': { const at = V3().fromArray(e.at); emit(at, V3(), new THREE.Color(0.9, 1.9, 0.5), 0.5, 0.9, 40, 4); frostBurst(at, 30); sfx(Audio.shatter, at, 1); break; }
      case 'crack': { const at = V3().fromArray(e.at); emit(at, V3(), new THREE.Color(2, 1.6, 0.6), 0.3, 0.4, 16, 3); sfx(Audio.clink, at, 0.8); if (world.soldiers[e.by] === mine) hitLabel('Armor cracked', false, true); break; }
      case 'seat': if (live && state.online && e.pilot !== myPilot) { renderToons(); } break;
      case 'end': if (state.online) { closeBattleMenus(); skipIntro(); } if (state.mode === 'play') endBattle(e.how, e.by); break;
    }
  }
}
function onPlayerHit(part, full, shooter) {
  $('hitflash').style.opacity = 1; setTimeout(() => $('hitflash').style.opacity = 0, 60);
  FX.shake = Math.max(FX.shake, full ? 1 : 0.5); if (shooter && shooter !== mySoldier()) damageDir(shooter.pos);
  if (isTouch) { try { navigator.vibrate && navigator.vibrate(full ? [60, 40, 60] : 30); } catch (e) { } }
  if (full) { log('You are frozen', 'enemy'); Music.setTension(0.4); P.charge = null; }
  else log(shooter && shooter !== mySoldier() ? `${label(shooter)} froze your ${part}` : `Your ${part} froze`, 'enemy');
}
function onTakeover(s) {
  // look out of the new body: its orientation becomes the view, level, no pitch
  P.bodyQ.copy(s.q).multiply(Y_FLIP); P.pitch = 0; P.tucked = !!s.tucked; P.charge = null;
  $('frozenbanner').hidden = true; $('hitflash').style.opacity = 0.6; setTimeout(() => $('hitflash').style.opacity = 0, 120);
  FX.fovKick = 1.6; Audio.whoosh(0.8); Audio.chime(3); Music.setTension(0.5);
  renderToons(); dlog('takeover', { to: s.id, toon: s.toon });
}
let waveT = null;
function waveBanner(t, sub, cls) { const b = $('wavebanner'); $('waveT').textContent = gs(t); $('waveS').textContent = gs(sub); b.className = cls || ''; b.hidden = true; void b.offsetWidth; b.hidden = false; clearTimeout(waveT); waveT = setTimeout(() => { b.hidden = true; }, 2700); }
let statusFlashT = 0, statusMsg = '';
// a room with gravity says hurt, down and back up where a weightless one says frozen and thawed (words.js, GRAV_SAY): every line the battle prints passes through here
function gravOn() { return gravityOn(world); }
const downedBy = new Map(), downedAt = new Map(); // a soldier a landing put down: the tick, and what it hit (its surface's key)
function gs(t) { return sayIn(world, t, net && net.room ? net.room.players.map(p => p.name) : []); } // the names in a line stay as they are
function gravText(el) { if (!gravOn()) return; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const t = gs(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; } }
function flashStatus(m) { statusMsg = gs(m); statusFlashT = 1.2; }
let hitLabelT = null;
// what your own blade has done since the page loaded, counted as the events arrive: read through the debug hook (the sandbox's duel says it under the picture)
const SWINGS = { swings: 0, chains: 0, bites: 0, strong: 0, glances: 0, clashes: 0, won: 0 };
const DULL = new THREE.Color(0.7, 0.78, 0.85); // a blade that glanced off: paler and smaller than a cut's ice
const WHITE_HOT = new THREE.Color(2.2, 2.2, 1.9); // sparks off a blade that met a blade, or a shot
function hitLabel(text, big, soft, ms) { const el = $('hitlabel'); el.textContent = gs(text); el.className = 'show' + (big ? ' full' : ''); el.style.color = soft ? 'var(--warn)' : ''; clearTimeout(hitLabelT); hitLabelT = setTimeout(() => el.className = '', ms || (big ? 700 : 400)); }
// the screen's edge flashes once: how strongly, and for how long
function hitFlash(opacity, ms) { const h = $('hitflash'); h.style.opacity = opacity; setTimeout(() => { h.style.opacity = 0; }, ms); }
function damageDir(from) {
  // which of 8 arcs around the crosshair lights: angle of the shooter in camera space
  _v2.subVectors(from, camera.position).applyQuaternion(_q.copy(camera.quaternion).invert()); const ang = Math.atan2(_v2.x, -_v2.y);
  const idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8; const a = $('dmg').children[idx]; if (!a) return;
  $('dmg').hidden = false; a.style.transform = `rotate(${idx * 45 - 90}deg) translateX(70px)`; a.style.opacity = 1; a.style.transition = 'none'; setTimeout(() => { a.style.transition = 'opacity .6s'; a.style.opacity = 0; }, 80);
}

/* ================= input ================= */
// Tell us: the picture is taken before anything covers the battle, and drawn again in the same task it is read in, or the canvas is already cleared
let tellFrom = 'pause'; // the screen the form gives back
function tellUs() {
  if (!tellOn() || state.watching) return; if (state.mode !== 'play' && state.mode !== 'pause') leaveMenu(menuBase()); tellFrom = state.mode === 'play' ? 'pause' : state.mode; if (!['pause', 'title', 'mp'].includes(tellFrom)) return;
  drawFrame(); openTell({ canvas: glCanvas, world, side: mySide(), online: state.online, room: net && net.room ? net.room.code || '' : '' });
  if (state.mode === 'play') togglePause(true); state.mode = 'tell'; showOnly('tell'); if (!isTouch) $('tellText').focus();
}
/* the watch (wrist.js): hold its key, or F5, and talk; let go and it is sent. The battle goes on under it. The picture is the frame on screen at the press, read after it is drawn and packed off the
   main thread, so the press costs the fight no frame */
const where = () => ({ world, side: mySide(), online: state.online, room: net && net.room ? net.room.code || '' : '' });
let ear = null;
// the notes that did not get through outlive the page, the last ten of them: whole when the browser has the room, else without their pictures
function keepNotes(list) { let all = list.slice(-10).map(({ picture, ...r }) => r); const fits = v => { store.set('tellLost', v); return JSON.stringify(store.get('tellLost', null)) === JSON.stringify(v); };
  if (fits(all)) return; all = all.map(r => ({ ...r, shot: null })); while (all.length && !fits(all)) all.shift(); } // (the oldest go first when even the voices are too many)
// the battle as it stands, with the picture on its way
function noteNow() { const r = reportNow(where()); r.picture = new Promise(ok => requestAnimationFrame(() => { try { const k = Math.min(1, 1600 / glCanvas.width), p = document.createElement('canvas'); p.width = Math.round(glCanvas.width * k); p.height = Math.round(glCanvas.height * k); p.getContext('2d').drawImage(glCanvas, 0, 0, p.width, p.height);
    p.toBlob(b => { if (!b) { ok(null); return; } const f = new FileReader(); f.onloadend = () => ok(typeof f.result === 'string' && f.result.length <= TELL.maxShot ? f.result : null); f.readAsDataURL(b); }, 'image/jpeg', 0.7); } catch { ok(null); } })); r.picture.then(p => { r.shot = p; }); return r; }
const PHONE_MS = 600000; // the phone stays up until it is put away (it went by itself after 20 seconds, under the eyes of somebody reading the map)
const wrist = makeWrist({ now: () => performance.now(), later: (ms, fn) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
  snap: noteNow,
  // (the browser's own question is never asked in a fight: it would take the mouse. The Tell us screen's Record asks it)
  async mic() { const may = await hearing(); if (may !== 'granted') return may === 'prompt' ? 'ask' : 'none'; const v = await listen(); if (!v) return 'none'; let m; try { m = Audio.hear(v.stream); } catch { m = { level: () => 0, stop() { } }; } const done = () => { m.stop(); if (ear === m) ear = null; }; ear = m; Audio.tick(0.5);
    return { stop: () => { done(); return v.stop(); }, drop: () => { done(); v.drop(); } }; },
  async send(r) { if (r.picture) { r.shot = await r.picture; delete r.picture; } return (await sendReport(r, true)).ok; }, keep: keepNotes, kept: store.get('tellLost', []),
  talk: { open: talkOpen, why: talkWhy, ready: () => !!SET.voice && SET.voiceBy !== 'own' && VOICE.state === 'ready' },
  quick: [['broken', 'bug', 'live'], ['unfair', 'bug'], ['idea', 'idea'], ['love', 'other', 'done']].map(([id, kind, tone]) => ({ id, kind, tone, label: WORDS.watch[id] })), menu: () => { const m = wristHook.menuFor && wristHook.menuFor(); if (m) return m; watchMenu = null; watchOpening = true; watchApps.home(); watchOpening = false; return watchMenu && { ...watchMenu, ms: PHONE_MS }; } });
/* said to the watch: its key held. What can be said is what is on it (watchvoice.js, from the same lists) and the orders, heard by the recogniser the talk key uses, in this page. What was done is shown on its face */
let said = [];
const spoken = () => { said = things(watchApps.all(), WORDS.watch.say); voiceMore(sentences(said)); return said; };
async function talkOpen() {
  if (!SET.voice || SET.voiceBy === 'own' || VOICE.state !== 'ready') return VOICE.state === 'getting' || VOICE.state === 'starting' ? 'wait' : 'off';
  const t0 = performance.now(), rec = tellOn() ? listen().catch(() => null) : Promise.resolve(null); // (kept beside it in case none of it is understood: then it can be sent to us as it was said)
  spoken(); if (!await holdToTalk()) { rec.then(v => v && v.drop()); return 'off'; } Audio.tick(0.5);
  return { stop: async () => { await letGo(); const v = await rec, n = v && await v.stop(); return heardIt(n && performance.now() - t0 > 2000 ? n.voice : null); }, drop: () => { talkDrop(); rec.then(v => v && v.drop()); } };
}
// what is being said, as it is said, and what it would do: { words, name, mark } for the watch's face, made again only when the words change
// (an order means something only to soldiers in a battle)
const heard = t => { const c = t ? understand(t, said, orderWords()) : null; return c && c.order && state.mode !== 'play' ? null : c; };
const LIVE = { t: null, o: null };
function liveWords() {
  const live = VOICE.auto ? woken(VOICE.live) || '' : VOICE.live; if (live === LIVE.t) return LIVE.o; LIVE.t = live; const c = heard(LIVE.t), o = c && c.order;
  const app = o ? 'orders' : c && c.app; return LIVE.o = { icon: c ? iconOf(o ? o.kind : c.id || c.app, app) : null, color: (c && c.thing && c.thing.it && c.thing.it.hue) || HUE[app], words: LIVE.t, name: o ? WORDS.set.voice.orders[o.kind] : c ? (c.thing.it ? c.thing.it.label : WORDS.watch.apps[c.app]) : '', mark: o ? (o.which == null ? '' : WORDS.watch.squad({ n: o.which })) : c && typeof c.v === 'boolean' ? WORDS.watch.apps[c.v ? 'on' : 'off'] : c && c.v ? (c.v > 0 ? '+' : '\u2212') : '' };
}
// gives what to do about what was heard
function heardIt(voice = null) {
  const c = heard(VOICE.raw), t = VOICE.heard, order = c && c.order;
  if (order) return () => { voiceOrder(order); return Object.assign([WORDS.set.voice.orders[order.kind], order.which == null ? '' : WORDS.watch.squad({ n: order.which })], { icon: iconOf(order.kind), color: HUE.orders }); };
  if (!c && voice) return () => { Audio.tick(0.2); wrist.open({ title: WORDS.watch.miss, items: [{ id: 'us', label: WORDS.watch.us }, { id: 'no', label: WORDS.watch.miss, tone: 'dim' }], sel: state.mode === 'play' ? 1 : 0, pick: id => { if (id === 'us') wrist.give(Object.assign(noteNow(), { voice, text: t ? `Said to the watch: ${t}` : '' })); } }); return null; };
  if (!c) return () => { Audio.tick(0.2); return Object.assign(t ? [WORDS.watch.miss, t] : [...WORDS.watch.quiet], { ok: false, icon: iconOf('tell') }); };
  return () => { Audio.click(); const was = c.id && watchApps.row(c.app, c.id), opens = !c.id || (c.v == null && was && (was.turn || was.nudge)); c.run(); if (opens) return null; const it = watchApps.row(c.app, c.id) || was; return Object.assign([it.label, it.mark && (it.turn || it.nudge) ? it.mark : ''], { icon: iconOf(c.id, c.app), color: it.hue || HUE[c.app] }); };
}
// no button at all (off until asked for): called by its name it comes up, and does what follows; its name alone opens it
FREE.start = () => spoken();
FREE.done = raw => {
  const t = woken(raw), up = wrist.hears; if (t == null || state.watching || wrist.busy) { wrist.hear(false); return; } if (state.mode !== 'play') { if (!MENUS.includes(state.mode)) { wrist.hear(false); return; } MW.show(); }
  VOICE.raw = t; VOICE.heard = t.replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim(); wrist.hear(false); if (!VOICE.heard) { if (!wrist.menu) watchApps.home(); return; }
  const lines = heardIt()(); if (lines && !wrist.menu) wrist.say(lines, 2600); else if (!up && !wrist.menu) wrist.close();
};
function hearFree() { FREE.on = worn() && !!SET.voiceFree && !!SET.voice && voiceBy() === 'vosk' && VOICE.state === 'ready' && (state.mode === 'play' || MENUS.includes(state.mode)) && !state.watching; if (VOICE.auto && !wrist.hears && woken(VOICE.live) != null) { if (state.mode !== 'play') MW.show(); wrist.hear(true); if (wrist.hears) Audio.tick(0.5); } }
// it cannot hear: the one press that lets it, which fetches the words once and asks for the microphone, so a battle of your own stands still meanwhile
function talkWhy(why) {
  const W = WORDS.watch; if (why === 'wait') return { title: voiceText(VOICE), items: [{ id: 'ok', label: W.apps.back }], pick: () => { } };
  return { title: W.talkOff, items: [...(BESIDE ? [{ id: 'on', label: W.turnOn }] : []), { id: 'no', label: W.apps.back, tone: 'dim' }], ms: 15000, pick: id => { if (id === 'on') talkTurnOn(); } };
}
async function talkTurnOn() {
  if (state.mode === 'play') togglePause(true); SET.voice = 1; SET.voiceBy = 'vosk'; TALK.asked = true; saveSettings(); renderKeymap(); voiceSays(VOICE);
  const tell = (l, ms) => { if (!wrist.held && !wrist.menu) { MW.show(); wrist.say(l, ms); } }, t = setInterval(() => tell([WORDS.watch.open, voiceText(VOICE) || ''], 4000), 400);
  const ok = await voiceOn(orderWords()); clearInterval(t); if (ok) spoken(); tell(ok ? WORDS.watch.ready : [WORDS.watch.deaf[0], voiceText(VOICE) || ''], 5000);
}
// the watch is worn only by who turned it on (Settings, Battle); the test room (menuFor) always has it
const watchWorn = () => !!SET.watchOn || !!wristHook.menuFor, worn = watchWorn;
const wristHook = { was: 'rest', menuFor: null, more: null, open: m => wrist.open(m), close: () => wrist.close(), say: l => wrist.say(l), get menu() { return wrist.menu; }, get busy() { return wrist.busy; }, can: () => !state.watching && state.mode === 'play' && !state.paused, home: () => watchApps.home(), get face() { return wrist.face; }, get lost() { return wrist.lost.length; } }; // menuFor: what a short press opens instead of the four answers; more(): apps of the test room's own on the phone's first screen
/* the watch's apps (watchapps.js): a short press raises it with the map on its face, the wheel goes through the apps, a click takes. Every switch here is the Settings screen's own button, pressed for you, so the two never differ.
   The menu a press opens is handed back to wrist.js; one opened from inside another goes straight on the watch */
let watchMenu = null, watchOpening = false, MW = null;
/* friends: the rooms open on the server, each its host and as many little men as are in it, joined or opened with one click; in a room, the ring is that room: its code, the two sides, Start. It connects when the ring is opened
   and lets go of the connection when the ring is gone and nothing came of it */
const FRIENDS = { look: 0, seen: '', copied: 0, linked: 0 };
const friendsHere = () => !!placeForTwo() || !state.watching && !state.training && (state.online || state.mode !== 'play') && !!((MP.here && MP.here.multiplayer) || (net && net.ws) || store.get('netServer', ''));
// the Multiplayer screen under the watch, connected, and then what was asked
async function friendsDo(fn) {
  if (state.mode !== 'mp') { const at = menuBase() === 'mp' ? 'mp' : 'title'; if (state.mode !== at) leaveMenu(at); if (state.mode !== 'mp') await openMp(); }
  if (!net || !net.ws) await connectOnce(); if (net && net.ws && state.mode === 'mp') fn();
}
function friendRows() {
  if (state.mode === 'play' && !state.online) { const play = placeForTwo(); return play ? [{ id: 'with', as: 'friends', label: WORDS.pair.invite, run: () => together({ play }) }] : []; } // (in a battle of his own: only the friend he asks into it)
  const W = WORDS.watch.apps, r = net && net.room, link = r && { id: 'link', label: performance.now() - FRIENDS.linked < 1500 && FRIENDS.linked ? W.copied : W.link, stay: true, mute: true, run: () => { shareLink(r.code, () => { FRIENDS.linked = performance.now(); setTimeout(friendsNew, 1600); friendsNew(); }); } }, code = r && { id: 'code', label: performance.now() - FRIENDS.copied < 1500 && FRIENDS.copied ? W.copied : r.code, stay: true, mute: true, run: () => { navigator.clipboard && navigator.clipboard.writeText(r.code).catch(() => { }); FRIENDS.copied = performance.now(); setTimeout(friendsNew, 1600); } };
  if (r && state.online) return [code, link, { id: 'out', label: W.out, tone: 'live', run: () => { if (state.mode !== 'play') leaveMenu('pause'); toTitle(); } }];
  if (r) { const two = r.config.battle === 'versus' || isArena(r.config.battle), names = sideNames(r.config.battle), mine = r.players.find(p => p.id === net.id), live = r.state === 'live';
    return [...(r.host === net.id && !live ? [{ id: 'begin', label: W.begin, run: () => net.send({ t: 'start' }) }] : []), code, link, ...(two ? [0, 1] : [0]).map(side => ({ id: 'side-' + side, label: names[side], mute: true, hue: side ? HUE.tell : HUE.orders, men: r.players.filter(p => p.side === side && p.connected).length, now: !!mine && mine.side === side, stay: true, run: () => { if (two && mine && mine.side !== side) net.send({ t: 'side', side }); } })), { id: 'out', label: W.out, tone: 'live', stay: true, run: () => net.send({ t: 'leave' }) }]; }
  return [...(net && net.ws ? net.rooms.slice(0, 9) : []).map(o => ({ id: 'r-' + o.code, label: o.host || o.code, as: 'mode-' + (Object.hasOwn(MODES, o.battle) ? o.battle : 'army'), men: +o.players || 0, mute: true, stay: true, run: () => friendsDo(() => joinCode(o.code)) })),
    { id: 'newroom', label: W.newroom, stay: true, run: () => friendsDo(() => { const b = document.querySelector(`#mpBattle button[data-v="${MSEL.mode}"]`) || document.querySelector('#mpBattle button[data-v="tdm"]'); if (b) b.click(); $('mpCreate').click(); }) }];
}
// something changed in the rooms: the ring, if it is up, shows it, with the light on what it was on
function friendsNew() {
  const m = wrist.menu; if (!m || m.app !== 'friends') return; const rows = friendRows(), seen = JSON.stringify(rows); if (seen === FRIENDS.seen) return; const at = rows.findIndex(x => x.id === m.items[m.sel].id), first = m.items[m.sel].id === 'newroom' || m.items[m.sel].id.startsWith('r-');
  watchApps.app('friends', at >= 0 ? at : m.items[m.sel].id === '<' ? rows.length : first ? 0 : Math.min(m.sel, rows.length - 1));
}
function friendsLook() {
  if (state.mode === 'play' && !state.online) return;
  FRIENDS.seen = JSON.stringify(friendRows()); if (FRIENDS.look) return; let idle = 0; const up = () => !!wrist.menu && wrist.menu.app === 'friends';
  if ((!net || !net.ws) && !connecting) { $('mpName').value = store.get('netName', '') || ''; $('mpServer').value = store.get('netServer', ''); connectOnce(); }
  FRIENDS.look = setInterval(() => {
    if (up()) { idle = 0; if (net && net.ws && !net.room) net.send({ t: 'list' }); return; } if (++idle < 2 || connecting) return; clearInterval(FRIENDS.look); FRIENDS.look = 0;
    if (net && !net.room && !state.online && state.mode !== 'mp' && menuBase() !== 'mp') leaveOnline();
  }, 2000);
}
// the screen under the one that is open: 'play', 'pause', 'mp' (the rooms online) or 'title' (the end of a battle too: going on from there leaves it)
const MENUS = ['title', 'modes', 'pause', 'end', 'settings', 'mp', 'help', 'news', 'get', 'credits'];
const menuBase = () => { const m = state.mode, b = m === 'settings' ? settingsReturn : m === 'help' ? helpReturn : m; return b === 'play' || b === 'pause' || b === 'mp' ? b : 'title'; };
// a battle of yours is going on, or stands still under a menu
const fighting = () => { const b = menuBase(); return b === 'play' || b === 'pause'; };
// what is open is put away the way its own Back does it, down to the screen under it
function leaveMenu(to) { const m = state.mode; if (m === 'settings') { closeSettings(); } else if (m === 'help') closeHelp(); else if (m === 'news' || m === 'get') closeNews(); else if (m === 'credits') closeCredits(); else if (m === 'modes') closeModes(); if (to === 'title' && state.mode !== 'title') toTitle(); }
// where a panel stands on the screen, as parts of it, for the watch's small picture of it: as it is now, or where it was made to be while it is put away
const PLACES = { left: [0.02, 0.05, 0.16, 0.2], compass: [0.3, 0.02, 0.4, 0.06], gatehud: [0.4, 0.1, 0.2, 0.12], mapbox: [0.02, 0.62, 0.18, 0.34], killfeed: [0.8, 0.05, 0.18, 0.16], suit: [0.23, 0.74, 0.1, 0.22], rounds: [0.8, 0.8, 0.18, 0.16], orders: [0.78, 0.5, 0.2, 0.26], wstrip: [0.4, 0.88, 0.2, 0.08], feed: [0.36, 0.72, 0.28, 0.1] };
const panelPlace = id => { const r = $(id) && $(id).getBoundingClientRect(); return r && r.width > 4 && r.height > 4 && state.mode === 'play' ? [r.left / innerWidth, r.top / innerHeight, r.width / innerWidth, r.height / innerHeight].map(v => +Math.max(0, Math.min(0.97, v)).toFixed(3)) : PLACES[id]; };
// what is not released yet is on the watch only on our own network, or on this machine
const UNRELEASED = tailnetPage(location);
const watchApps = (() => {
  const W = WORDS.watch.apps, onOff = v => v ? W.on : W.off, press = (id, v) => { const b = [...$(id).querySelectorAll('button')].find(x => +x.dataset.v === v); if (b) b.click(); saveSettings(); };
  const flip = (id, key, label) => ({ id: key, label, mark: onOff(SET[key]), stay: true, on: !!SET[key], turn: v => press(id, v ? 1 : 0), run: () => press(id, SET[key] ? 0 : 1) });
  const slide = (id, key, label, steps) => { const to = v => { const el = $(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); saveSettings(); }, over = () => steps.find(v => v > SET[key] + 1e-6), under = () => steps.findLast(v => v < SET[key] - 1e-6);
    return { id: key, label, mark: String(SET[key]), level: (SET[key] - steps[0]) / (steps.at(-1) - steps[0]), stay: true, nudge: d => { to((d > 0 ? over() : under()) ?? SET[key]); if (key === 'music' && d > 0 && !SET.musicOn) press('sMusicOn', 1); }, run: () => to(over() ?? steps[0]) }; };
  const own = () => !state.online, modeWord = k => WORDS.modes.names[k] || (MODES[k] && MODES[k].name) || k;
  // your own battle, changed from inside: each is an op of the rules' (sandbox.js), done at once, under the pause too, so the dial shows what came of it
  const mine = () => fighting() && own() && !!world && !!(world.own || world.sandbox) && !state.training && !!me(), change = (...ops) => { OPS.push(...ops); while (OPS.length) simStep(); };
  // a room with friends is its server's: the host may stop everyone in it, where the server knows how
  const hosting = () => state.online && !state.watching && fighting() && !!world && !!net && !!net.room && net.room.host === net.id && net.room.players.filter(p => p.connected).length === 1 && (net.room.can || []).includes('still'), stand = on => { if (state.online) net.send({ t: 'still', on }); else change({ op: 'still', on }); };
  // who fights on a side, but you: no policeman, nobody in the cells, and not the men who wait at a city's games, who fight in those and nowhere else
  const men = side => world.soldiers.filter(s => s.army.side === side && !s.gone && !(s.dormant && s.zombie) && !s.cop && !s.police && !s.inmate && !s.gamer && s !== mySoldier()), planOf = id => { const p = modePlan(id, 'tdm'); p.toJSON = () => id; return p; }; // (toJSON: the dial asks whether what it shows has changed, and a room has not)
  // where the next man appears: in front of you, each a turn further round, and never inside a star. Where there is weight he stands on what you stand on, if there is room on it
  const within = (st, p, m) => Math.abs(p.x - st.c.x) < st.h.x + m && Math.abs(p.y - st.c.y) < st.h.y + m && Math.abs(p.z - st.c.z) < st.h.z + m, over = p => world.stars.some(st => Math.abs(p.x - st.c.x) < st.h.x - 0.4 && Math.abs(p.z - st.c.z) < st.h.z - 0.4 && p.y - st.max.y > 0 && p.y - st.max.y < 2.5) || !!world.groundAt && p.y - world.groundAt(p.x, p.z) < 2.5 || p.y + HY < 2.5;
  function spot(far) { const s = mySoldier(), f = aimForward(V3()), u = V3(0, 1, 0).applyQuaternion(P.bodyQ), r = V3().crossVectors(f, u).normalize(), n = men(0).length + men(1).length; u.crossVectors(r, f);
    if (world.gravity > 0) { const yaw = Math.atan2(f.x, f.z) + n * 0.31 % 0.35; /* before him, nearer if need be, and only then round him */ for (const m of [5, 18]) for (const k of [1, 0.75, 0.5, 0.3]) for (let i = 0; i < m; i++) { const a = yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35, d = far * k, p = V3(s.pos.x + Math.sin(a) * d, s.pos.y + 0.3, s.pos.z + Math.cos(a) * d);
      if (over(p) && !world.stars.some(st => within(st, p, 0.55)) && !world.soldiers.some(o => !o.gone && o.pos.distanceToSquared(p) < 1.5)) return p.toArray(); } }
    for (let i = 0; ; i++) { const k = n + 1 + i * 3, a = k * 2.39996, d = 2.5 + 1.1 * Math.sqrt(k % 40), p = s.pos.clone().addScaledVector(f, far).addScaledVector(r, Math.cos(a) * d).addScaledVector(u, Math.sin(a) * d); if (i > 20 || !world.stars.some(st => within(st, p, 1))) return p.toArray(); } }
  function moreMen(side, d, far) { const all = men(side); if (d > 0) { if (all.length < 40) change({ op: 'bot', at: spot(far), side, level: SET.diff, ...(world.games ? { brawl: true } : {}) }); return; }
    const from = mySoldier().pos, last = all.filter(s => s.pilot == null).sort((a, b) => b.pos.distanceToSquared(from) - a.pos.distanceToSquared(from))[0]; if (last) change({ op: 'remove', id: last.id }); }
  // a side's size: in a battle the men themselves, anywhere else what the next one starts with
  const sideRow = (id, label, i, far) => { const live = mine(), side = live ? (i ? 1 - mySide() : mySide()) : i, n = live ? men(side).length : sizes(MSEL.mode, SET.teams)[i ? 'theirs' : 'ours'] - (i ? 0 : 1), most = live ? 40 : TEAM_MAX - (i ? 0 : 1), d1 = d => { if (live) moreMen(side, d, far); else { SET.teams[i] = stepTeam(SET.teams[i], d); saveSettings(); } };
    return { id, label, hue: i ? HUE.tell : HUE.orders, mark: String(n), men: n, level: n / most, stay: true, nudge: d1, run: () => d1(1) }; };
  const G = [0, 1.6, 3.7, 9.8, 14, 25];
  // one of a few choices, as a level: at, how many, what each is called
  const steps = (id, label, n, at, mark, to) => ({ id, label, mark, level: n > 1 ? at / (n - 1) : 0, stay: true, nudge: d => { const i = Math.max(0, Math.min(n - 1, at + d)); if (i !== at) to(i); }, run: () => to((at + 1) % n) });
  // what he carries, changed: now, if a battle of his own is on, and in every place of the Sandbox after it; Start again keeps it too
  const carry = (on, o) => { SBX.kit = { ...SBX.kit, ...o }; if (!on) return; if (!SBX.scene && SBX.last) SBX.last.opts = { ...SBX.last.opts, ...(o.arms ? { arms: o.arms } : {}), ...(o.grenades != null ? { grenades: o.grenades } : {}), ...(o.mines != null ? { mines: o.mines } : {}) }; change({ op: 'kit', ...o }); };
  // the magazines each gun has, the endless gun the most of all; how long the frozen float about
  const magRow = on => { const L = [...MAGS.filter(Boolean), 0], n = on ? (world.ammo == null ? 0 : world.ammo + 1) : magsOf(SET.mags), at = Math.max(0, L.indexOf(n)); return steps('mags', WORDS.modes.mags, L.length, at, n ? String(n) : W.endlessMags, i => { SET.mags = L[i]; saveSettings(); carry(on, { mags: L[i] - 1 }); }); };
  // (always there: dim where nobody floats about, and in a mode that has no choice of it)
  const bodyRow = on => { const mode = on ? world.battle : MSEL.mode; if (!bodiesRow(mode) || on && world.gravity > 0) return { id: 'bodies', label: WORDS.modes.bodies, level: 0, idle: true, nudge() { }, run() { } };
    const L = bodyStays(mode), s = L.includes(SET.bodies) ? SET.bodies : null; return steps('bodies', WORDS.modes.bodies, L.length, L.indexOf(s), WORDS.modes.bodiesOpts({ s, normal: bodiesNormal(mode) }), i => { SET.bodies = L[i]; saveSettings(); if (on) change({ op: 'bodies', s: L[i] }); }); };
  const reachRow = (big = false) => { const now = big ? CMAP.range : RANGES.includes(SET.mapRange) ? SET.mapRange : 'mid'; return steps('mapRange', W.reach, RANGES.length, RANGES.indexOf(now), W.reaches[now], i => { if (big) CMAP.range = RANGES[i]; else { SET.mapRange = RANGES[i]; saveSettings(); } }); };
  // the scene he is in, and a place opened from wherever the watch is
  const here = () => fighting() && SBX.scene ? SBX.scene.id : null, enter = id => { Audio.init(); if (state.mode !== 'play') leaveMenu('title'); loadScene(id); lockMouse(); };
  const lists = {
    // (where they are after him already, in the chase, they go when they lose him: nobody sends them away)
    cops: () => { const on = fighting() && copsMay(), n = on ? policeAfter() : 0, now = () => { if (!DUO) while (OPS.length) simStep(); };
      return [...(on ? [{ id: 'cops-on', label: W['cops-on'], mark: n ? String(n) : '', stay: true, run: () => { copsOnMe(); now(); } }, ...(lists.whom().length ? [{ id: 'whom', label: W.whom, more: true, to: 'whom', mute: true, run() { } }] : []), ...(!world.chase && (n || world.call) ? [{ id: 'cops-off', label: W['cops-off'], stay: true, run: () => { askCops({ op: 'cop', off: true }); now(); } }] : [])] : []), ...(DUO ? [] : [{ id: 'run', label: W.run, now: here() === 'chase', run: () => enter('chase') }])]; },
    // everybody they can be sent after, the nearest first
    whom: () => fighting() && copsMay() ? tagList().filter(s => s && (world.chase ? s.pilot != null : mayCall(s))).map(s => ({ id: 'who-' + s.id, as: 'cops-after', label: tagName(s), mark: world.wanted === s.id || world.call && world.call.id === s.id ? '' : W.metres({ n: Math.round(s.pos.distanceTo(mySoldier().pos)) }), mute: true, now: world.wanted === s.id || !!world.call && world.call.id === s.id, run: () => { callCops(s); if (!DUO) while (OPS.length) simStep(); } })) : [],
    freeze: () => world && world.still ? [{ id: 'thaw', label: W.thaw, now: true, run: () => stand(false) }] : [{ id: 'freeze', label: W.freeze, now: false, run: () => stand(true) }],
    // a room is its own picture from above; the ones with weather are places to fly in, yours alone until you put men in them
    room: () => [...ROOM_IDS.map(id => ({ id: 'room-' + id, label: MAPS[id], plan: planOf(id), now: fighting() ? world.map === id : chosenMap() === id, run: () => { const F = modeFacts(MSEL.mode); if ((F.room && F.room !== id) || (F.rooms && !F.rooms.includes(id))) { MSEL.mode = 'tdm'; store.set('modesPick', MSEL); } SET.map = id; saveSettings(); if (state.mode !== 'play') leaveMenu('title'); playChosen(); skipIntro(); } }))],
    /* the Sandbox: places, people, the world, you, the police (cops, above), and on our own network what is not released yet (tailnet.js) */
    places: () => DUO ? [] : [['cube', 'sandbox', 'cube'], ['dojo', 'duel-swing', 'dojo'], ['playground', 'playground', 'playground'], ['city', 'city3', 'city'], ...(UNRELEASED ? [['opencity', 'opencity', 'opencity'], ['rooftops', 'rooftops', 'rooftops']] : [])].map(([id, scene, map]) => ({ id: 'place-' + id, label: W.placed[id], now: fighting() && world.map === map, run: () => enter(scene) })),
    // every place of the world he is in (pingway.js), and the way to it: he goes there himself
    ping: () => { const s = fighting() && mySoldier(); return s ? pingPlaces(world).filter(p => pinged() === p.id || !p.there(s)).map(p => ({ id: 'ping-' + p.id, as: p.icon, label: W.pings[p.id] || p.name, mark: W.metres({ n: Math.round(nearDoor(p.sign || p.at, s.pos).distanceTo(s.pos)) }), now: pinged() === p.id, run: () => { pingTo(world, s, p.id); } })) : []; },
    people: () => { const on = mine(), lv = v => { press('sDiff', v); SET.diff = v; saveSettings(); if (on) change({ op: 'rule', key: 'bots.0', value: v }, { op: 'rule', key: 'bots.1', value: v }); };
      return [sideRow('against', W.against, 1, 16), sideRow('with', W.with, 0, 11), { id: 'skill', label: W.skill, mark: WORDS.set.levels[SET.diff], level: SET.diff / 2, stay: true, nudge: d => lv(Math.max(0, Math.min(2, SET.diff + d))), run: () => lv((SET.diff + 1) % 3) }, bodyRow(on), ...(on && world.arena && !world.sv ? [{ id: 'clear', label: W.clear, stay: true, run: () => change({ op: 'clear', keep: [], all: true }) }] : [])]; },
    world: () => { if (!mine()) return []; const g = world.gravity, at = G.reduce((b, v, i) => Math.abs(v - g) < Math.abs(G[b] - g) ? i : b, 0), grav = i => change({ op: 'gravity', g: G[Math.max(0, Math.min(G.length - 1, i))] });
      return [{ id: 'gravity', label: W.gravity, mark: g ? (g / 9.8).toFixed(1) + ' g' : '0', level: at / (G.length - 1), stay: true, nudge: d => grav(at + d), run: () => grav((at + 1) % G.length) },
        ...(world.arena && !world.sv && (world.limits || Number.isFinite(world.def.timeLimit)) ? [{ id: 'endless', label: W.endless, mark: onOff(!!world.limits), on: !!world.limits, stay: true, turn: v => change({ op: 'endless', on: !!v }), run: () => change({ op: 'endless', on: !world.limits }) }] : []),
        { ...lists.freeze()[0], mute: true, stay: true }]; },
    me: () => { const live = mine(), on = live && !world.sv, sw = (id, op, label, has) => { const is = on ? !!world[has] : !!SET[id], to = v => { SET[id] = v; saveSettings(); carry(on, { [op]: !!v }); }; return { id, label, mark: onOff(is), on: is, stay: true, turn: to, run: () => to(!is) }; };
      return [...(live ? [{ id: 'mend', label: W.mend, run: () => { const s = mySoldier(); if (s) change({ op: 'set', id: s.id, whole: true }); } }] : []), { id: 'kit', label: W.kit, more: true, to: 'kit', mute: true, run() { } }, sw('nades', 'grenades', W.nades, 'grenadesOn'), sw('mines', 'mines', W.mines, 'minesOn'), magRow(on)]; },
    kit: () => { const on = mine() && !world.sv, now = on ? world.arms : Object.hasOwn(LOADOUTS, SET.arms) ? SET.arms : DEFAULT_ARMS;
      return ARMS_IDS.map(id => ({ id: 'arms-' + id, label: LOADOUTS[id].name, now: now === id, stay: true, run: () => { SET.arms = id; saveSettings(); document.body.dataset.arms = id; if (on) armSent = null; carry(on, { arms: id }); } })); },
    orders: () => ORDER_ACTIONS.map(k => ({ id: k, label: WORDS.set.voice.orders[k], run: () => { orderFromPlayer(k); Audio.click(); } })),
    play: () => [...(own() && fighting() ? [{ id: 'again', label: W.again, run: () => { if (state.mode !== 'play') leaveMenu('pause'); restartOnSpot(); } }] : []), ...(fighting() ? [state.mode === 'play' ? { id: 'pause', label: W.pause, run: () => togglePause(true) } : { id: 'resume', label: W.resume, run: () => { leaveMenu('pause'); togglePause(false); lockMouse(); } }] : []),
      ...(own() ? MODE_IDS.map(k => ({ id: 'mode-' + k, label: modeWord(k), now: MSEL.mode === k, run: () => { MSEL.mode = k; store.set('modesPick', MSEL); if (state.mode !== 'play') leaveMenu('title'); playChosen(); skipIntro(); } })) : []), ...(fighting() ? [{ id: 'leave', label: W.leave, tone: 'live', run: () => { if (state.mode !== 'play') leaveMenu('pause'); toTitle(); } }] : [])],
    friends: () => friendRows(),
    // the colours of both sides, put on as you turn
    suit: () => {
      const on = (color, u) => ({ color, second: u.second, accent: u.accent, bulk: u.bulk, big: u.big }), look = side => suitFor(WARD, side), army = side => WARD[side].color ?? ARMY_OWN[side], three = side => [1, 0, 2].map(i => on(army(side), look(side)));
      const put = () => { SET.wardrobe = WARD; saveSettings(); if (!world) return; dressAll(); if (world.flags) setFlags(world, world.armies.slice(0, 2).map(a => a.color)); }, all = (side, o) => { Object.assign(WARD[side], o); put(); };
      const dye = (id, label, side, list, now, to) => { const at = list.reduce((b, c, i) => near(c, now) < near(list[b], now) ? i : b, 0), go = i => to(list[(i + list.length) % list.length]); return { id, label, mark: '', wear: three(side), hue: '#' + now.toString(16).padStart(6, '0'), level: at / (list.length - 1), stay: true, nudge: d => go(at + d), run: () => go(at + 1) }; };
      const near = (a, b) => [16, 8, 0].reduce((n, s) => n + ((a >> s & 255) - (b >> s & 255)) ** 2, 0), me0 = look('ours');
      return [...XAPPS.rows('dressing'),
        dye('ours', W.ours, 'ours', SWATCH.army, army('ours'), c => { WARD.ours.color = c; put(); }), dye('theirs', W.theirs, 'theirs', SWATCH.army, army('theirs'), c => { WARD.theirs.color = c; put(); }), dye('cloth', W.cloth, 'ours', SWATCH.second, me0.second, c => all('ours', { second: c })), dye('accent', W.accent, 'ours', SWATCH.accent, me0.accent, c => all('ours', { accent: c })),
        { id: 'plain', label: W.plain, stay: true, run: () => { WARD = cleanWardrobe(null); put(); } }]; }, // (the game's own colours)
    // the map: how far it reaches (the picture is phone.js's)
    map: () => [reachRow(roomForBig())],
    // the rest of Settings, from the phone's own
    set: () => [{ id: 'to-settings', label: W.allset, more: true, run: () => { const at = menuBase(); if (state.mode === 'play') togglePause(true); else leaveMenu(at); openSettings(at === 'play' ? 'pause' : at); } }],
    // the other screens: over a battle only those that give it back
    go: () => { const T = WORDS.title, at = menuBase(), to = (id, label, fn) => ({ id: 'to-' + id, label, run: () => { if (state.mode === 'play') togglePause(true); else leaveMenu(at); fn(at === 'play' ? 'pause' : at); } });
      return [...(at === 'mp' ? [] : [to('help', T.help, from => openHelp(from))]), ...(at === 'title' ? [to('modes', T.modes, () => openModes()), to('mp', T.multiplayer, () => openMp()), to('first', T.first, () => playFirst()), to('train', T.tutorial, () => $('trainBtn').click()), to('practice', T.practice, () => $('practiceBtn').click()), ...(import.meta.env.VITE_TRY ? [to('lab', T.lab, () => $('labBtn').click())] : []), ...(BESIDE ? [to('news', WORDS.news.open, () => openNews())] : [])] : [])]; },
    // what stands on the glass: all of it at once, or one at a time
    screen: () => { const some = PANELS.some(id => !HUDED.isOff(id)); return [{ id: 'all', label: W.all, mark: onOff(some), stay: true, every: true, on: some, turn: v => HUDED.show(PANELS, v), run: () => HUDED.show(PANELS, !some) }, ...PANELS.map(id => ({ id, label: WORDS.set.hud.panels[id], mark: onOff(!HUDED.isOff(id)), stay: true, place: panelPlace(id), on: !HUDED.isOff(id), turn: v => HUDED.show([id], v), run: () => HUDED.show([id], HUDED.isOff(id)) })), flip('sPreview', 'preview', WORDS.set.rings)]; },
    look: () => [flip('sComic', 'comic', WORDS.set.comic), flip('sHints', 'hints', WORDS.set.hints), flip('sMapTurn', 'mapTurn', WORDS.set.map + ' ' + WORDS.set.mapTurns.toLowerCase()), reachRow(),
      { id: 'quality', label: WORDS.set.quality, mark: SET.quality < 0 ? 'Auto' : QUALITY[SET.quality].name, level: (SET.quality + 1) / 3, stay: true, nudge: d => press('sQuality', Math.max(-1, Math.min(2, SET.quality + d))), run: () => press('sQuality', SET.quality >= 2 ? -1 : SET.quality + 1) }, slide('sFov', 'fov', W.view, [60, 70, 80, 90, 100, 110]), KL.on ? { ...slide('sTurn', 'turnSpeed', WORDS.set.noMouse.turn, [60, 100, 140, 180, 220, 260, 300]), id: 'sens' } : slide('sSens', 'sens', W.aim, [0.4, 0.6, 0.8, 1, 1.2, 1.5, 2, 2.5])],
    sound: () => [...(!BESIDE ? [] : [{ id: 'free', label: W.free, mark: onOff(SET.voiceFree), on: !!SET.voiceFree, stay: !!SET.voiceFree || VOICE.state === 'ready', turn: v => { SET.voiceFree = v ? 1 : 0; saveSettings(); if (v && VOICE.state !== 'ready') talkTurnOn(); }, run() { this.turn(!SET.voiceFree); } }]), flip('sMusicOn', 'musicOn', W.music), slide('sMusic', 'music', W.volume, [0, 20, 40, 60, 80, 100]), slide('sSfx', 'sfx', W.sfx, [0, 20, 40, 60, 80, 100])],
    tell: () => [{ id: 'note', label: W.tell, run: () => tellNow() }],
    // the experiments (experiments.js): one switch each, the one place they are turned
    exp: () => EXPERIMENTS.map(({ id }) => { const is = on(id); return { id: 'exp-' + id, label: WORDS.exp.names[id], mark: onOff(is), on: is, stay: true, turn: v => expTurn(id, v), run: () => expTurn(id, !is) }; }),
  };
  // (a menu opened by the press itself is returned to it; any later one is put up here)
  return makeApps({ words: W, lists: new Proxy(lists, { get: (t, k) => t[k] || XAPPS.lists[k] }), open: m => { if (m.app === 'friends') friendsLook(); if (watchOpening) watchMenu = m; else wrist.open({ ...m, ms: PHONE_MS }); }, get: () => SET.watch, set: v => { SET.watch = v; saveSettings(); }, has: id => XAPPS.ids.includes(id) ? XAPPS.show[id]() : id === 'map' ? fighting() : id === 'freeze' ? mine() || hosting() : id === 'room' || id === 'sand' || UNDER[id] && UNDER[id] !== 'set' ? own() && menuBase() !== 'mp' && !(state.training && fighting()) : id === 'suit' ? state.mode !== 'dress' && !state.training : id === 'friends' ? friendsHere() : id === 'ping' ? lists.ping().length > 0 : id === 'orders' ? state.mode === 'play' : id === 'play' ? menuBase() !== 'mp' : id === 'tell' ? BESIDE : id === 'go' ? menuBase() !== 'mp' : true, extra: () => [...(wristHook.more ? wristHook.more() : []), ...(window.__holdthat?.extraApps || [])] });
})();
// over the title and the menus it is the same phone (phone.js), for everybody: the watch's key brings it, and puts it away. Not over the form, nor where a key is being chosen, nor in a room online with a fight going on under it
const menuPhone = () => MENUS.includes(state.mode) && !state.watching;
MW = { on: false, get up() { return MW.on; }, show() { if (menuPhone()) MW.on = true; }, lower() { MW.on = false; wrist.close(); }, raise() { if (!menuPhone()) return; MW.on = true; Audio.init(); Audio.tick(0.5); watchApps.home(); },
  draw() { if (MW.on && (!menuPhone() || wrist.face === 'rest')) { MW.on = false; wrist.close(); } document.body.classList.toggle('phonemenu', MW.on); } }; /* (on: the phone is up over a menu; it goes down with what is on it) */
window.addEventListener('wheel', e => { if (!MW.up) return; e.preventDefault(); e.stopPropagation(); watchWheel(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY); }, { passive: false, capture: true });
/* the wheel's press, for who wears the watch: held, you talk to it; short, the list, or away with it. A press beside the phone puts its list away, and sends a note that is being said */
window.addEventListener('mousedown', e => { if (e.button === 1 && worn() && menuPhone()) { e.preventDefault(); Audio.init(); MW.show(); wrist.press(true); } }, true);
window.addEventListener('pointerdown', e => { if (!MW.up || e.button !== 0 || PHONE.el.contains(e.target)) return; if (wrist.free) wrist.press(); else if (wrist.menu) MW.lower(); }, true);
$('wristdial').append(wristWatch.canvas);
// in a battle the watch's screen is the phone on the glass (phone.js): the arm stays down
const PHONE = makePhone({ words: WORDS.watch, isTouch, pick: () => { Audio.click(); watchPick(); }, hover: i => { if (wrist.at(i)) Audio.tick(0.2); }, step: (i, d) => { Audio.tick(0.3); wrist.side(d, i); }, close: () => wrist.close(), back: () => wrist.back(), tap: () => { if (wrist.free) wrist.press(); },
  open: () => { if (state.mode === 'play') { if (wristHook.can()) { Audio.init(); Audio.tick(0.5); watchApps.home(); } } else MW.raise(); } });
const armUp = () => false, phoneTab = () => isTouch && !wristHook.menuFor && (state.mode === 'play' ? wristHook.can() : menuPhone());
// Tell us, from anywhere: it listens at once and the next press sends it, with the picture. With no microphone allowed yet it is the form, where the browser may ask and where words can be typed
async function tellNow() { if (!tellOn()) { wrist.say(WORDS.watch.failed); return; } const menu = state.mode !== 'play'; if ((await hearing()) !== 'granted') { tellUs(); return; } if (menu) MW.show(); wrist.note(); }
const watchInView = () => state.mode === 'play' && wristWatch.group.visible && vmLeftShown(); // the arm is down and its face in view: the map lives there too
const mapOnWatch = () => !!wrist.menu && wrist.menu.app === 'map';
// (how often it has been used: the little mouse that shows how goes after the third)
const watchPick = () => { if (!(SET.watchUsed >= 3)) { SET.watchUsed = (SET.watchUsed || 0) + 1; saveSettings(); } wrist.pick(); };
// the menu on it: a notch of the wheel is a row
const WROW = { sum: 0, at: -1e9 };
function watchWheel(dy, t = performance.now()) { if (t - WROW.at > 300 || Math.sign(dy) !== Math.sign(WROW.sum)) WROW.sum = 0; WROW.at = t; WROW.sum += dy; if (Math.abs(WROW.sum) >= WHEEL.notch) { wrist.turn(Math.sign(WROW.sum)); WROW.sum = 0; Audio.tick(0.3); } }
// the watch's key: held, you talk to the watch. F5: held, a note to the developers (a server with no inbox takes none)
// the arrows and the d-pad on it: over the grid of apps every way, in a list up and down, and sideways a level or a switch (left on any other row is the way back)
function phoneMove(dx, dy) { const m = wrist.menu; if (!m) return; Audio.tick(0.3); if (m.grid) wrist.at(gridStep(m.sel, m.items.length, PHONE.cols(), dx, dy)); else if (dy) wrist.turn(dy); else if (!wrist.side(dx) && dx < 0) wrist.back(); }
const wristDown = (note = false) => { if (!wristHook.can()) return; Audio.init(); if (note && !tellOn()) return; wrist.press(!note); };
initTell({ version: __APP_VERSION__, toBoard: text => { boardFrom = tellFrom; Audio.init(); state.mode = 'board'; showOnly('board'); board.open(); board.compose(text); }, ready: () => { $('pauseTell').hidden = !tellOn() || state.watching; $('tellBtn').hidden = !tellOn(); if (tellOn()) wrist.resend(); addEventListener('online', () => wrist.resend()); }, closed: () => { if (state.mode === 'tell') { state.mode = tellFrom; showOnly(tellFrom); } } });
// everyone stopped, or going on: the cold spreads over the picture, or goes back (post.js)
const STOP = { k: 0 };
function stopDraw(dt) { const to = world && world.still && !LK.play ? 1 : 0; if (STOP.k !== to) { STOP.k = to ? Math.min(1, STOP.k + dt / 0.55) : Math.max(0, STOP.k - dt / 0.3); composer.setIce(STOP.k); } }
/* Police, anywhere and at any moment of a battle of your own (sim/police.js): the key, a button of the player's, the pause and the phone all come here. Under the pause it is done at once, as the phone's hands on a battle are; not in a game for two, whose clock is the page round it */
const copsMay = () => !!world && !state.online && !state.attract && !!(world.own || world.sandbox) && !!me();
function askCops(op = { op: 'cop' }) { if (!copsMay()) return; OPS.push(world.games && !world.chase ? { ...op, brawl: true } : op); if (state.paused && !DUO) while (OPS.length) simStep(); }
/* The key calls the police on whoever you look at (or, looking at nobody, on the one they are after, else the nearest enemy); held (TAG.hold ms) they come after you. In a chase they are there already: a tap is one more, or sets them on your friend if you look at them. Whoever is nearest the middle of the picture within TAG.cone counts */
const TAG = { hold: 350, cone: 0.97, t: 0 }, _tagD = V3();
function tagSeen() {
  const from = camera.getWorldPosition(V3()), dir = camera.getWorldDirection(V3()), mine = mySoldier(); let best = null, bc = TAG.cone; bind(world);
  for (const s of world.soldiers) { if (s === mine || s.gone || s.dormant || s.orb || s.police || s.cop || s.inmate || s.full) continue; _tagD.subVectors(s.rpos || s.pos, from); const d = _tagD.length(), c = _tagD.dot(dir) / (d || 1); if (c > bc && los(from, s.pos)) { bc = c; best = s; } } return best;
}
function callWho() { const s = tagSeen(); if (s) return s; const w = wantedNow(world), mine = mySoldier(); if (w && w !== mine) return w; if (!mine) return null; let best = null, bd = Infinity; for (const o of world.soldiers) if (o.army.side !== mine.army.side && mayCall(o) && !o.dormant && !o.army.inert) { const d = o.pos.distanceToSquared(mine.pos); if (d < bd) { bd = d; best = o; } } return best; }
function callCops(s = callWho()) { if (world.chase) { const o = s && s !== mySoldier() && s.pilot != null ? s : null; askCops(o ? { op: 'cop', after: o.id } : { op: 'cop' }); } else if (s && s !== mySoldier()) askCops({ op: 'cop', call: s.id, cuff: true }); else copsOnMe(); }
// (whoever they were called on is let go first: else the next one goes after him too)
function copsOnMe() { if (world.wanted != null || world.call) askCops({ op: 'cop', after: null }); if (!world.chase || world.wanted == null) askCops(); }
function copsDown() { if (!copsMay()) return; clearTimeout(TAG.t); TAG.t = setTimeout(() => { TAG.t = 0; if (copsMay()) copsOnMe(); }, TAG.hold); }
function copsUp(cancelled) { if (!TAG.t) return; clearTimeout(TAG.t); TAG.t = 0; if (!cancelled && copsMay()) callCops(); }
// everybody they can be sent after, you first and then the nearest, for the phone's row
const tagList = () => { const me0 = mySoldier(); return [null, ...world.soldiers.filter(s => s !== me0 && !s.gone && !s.dormant && !s.orb && !s.police && !s.cop && !s.inmate).sort((a, b) => a.pos.distanceToSquared(me0.pos) - b.pos.distanceToSquared(me0.pos)).slice(0, 20)]; };
// how many are after somebody, or on their way: those at their posts in a city at peace are after nobody
const policeAfter = () => { const C = world.chase; return C ? (C.phase === 'free' ? 0 : copsNow(world)) + (C.owed | 0) : copsNow(world); };
const tagName = s => !s || s === mySoldier() ? WORDS.chase.you : label(s);
const copsLabel = () => { $('pauseCops').hidden = !copsMay() || state.watching; $('pauseCops').textContent = WORDS.pause.cops(copsMay() ? copsNow(world) : 0); };
$('pauseCops').addEventListener('click', () => { Audio.click(); callCops(); copsLabel(); resumeGame(); });
// what came of something asked of your own battle. A battle changed this much cannot be shown again from its snapshots (lastkill.js)
function sandboxed(e) {
  if (e.op === 'still') { if (e.on) { Audio.iceBurst(1); Audio.whoosh(0.8); } else Audio.whoosh(0.6); }
  if (e.op === 'bot' || e.op === 'remove' || e.op === 'clear' || e.op === 'kit' || e.op === 'cop') LK.rec.on = false;
  if (e.op === 'bot' && !SBX.scene || e.op === 'cop' && !world.chase) dressAll();
  if (e.op === 'cop') { if (e.n) Audio.whistle(0.6); flashStatus(e.after === undefined ? WORDS.watch.apps.cops + ': ' + e.n : WORDS.chase.after + ' ' + tagName(world.soldiers[e.after])); }
}
const ORDER_ACTIONS = ['follow', 'hold', 'gate', 'spread', 'lock'];
const hourNow = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const typing = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA');
// the network readout (netstat.js measures, net.js sends): a small panel in a corner of an online battle with the last 2 s of the connection, on and off with Shift+N
const NS = { on: false, shown: undefined };
function netReadout() {
  const el = $('netstat'), on = NS.on && state.online && !!net && !!net.world; if (el.hidden === on) el.hidden = !on; if (!on) return;
  const m = net.stat.last; if (m === NS.shown) return; NS.shown = m;
  el.innerHTML = `<b>${WORDS.netstat.head}</b>` + (m ? WORDS.netstat.rows(m).map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('') : `<span class="wait">${WORDS.netstat.wait}</span>`);
}
// a key held or pressed on the drawn keyboard's page is shown there, and walks no menu
const keyShows = e => state.mode === 'settings' && settingsTab === 'keys' && settingsDev === 'key' && !LT.on && !isTouch && !KEY_WALK.includes(e.code) && !e.ctrlKey && !e.altKey && !e.metaKey;
// a key pressed with Shift, Ctrl or Alt held is a key of its own when something is on the pair (keychord.js): from here on, down and up, it goes by that name
{ const pairs = new Map(), name = (e, c) => { Object.defineProperty(e, 'raw', { value: e.code }); Object.defineProperty(e, 'code', { value: c }); };
  window.addEventListener('keydown', e => { if (e.repeat && pairs.has(e.code)) { e.preventDefault(); name(e, pairs.get(e.code)); return; } if (state.mode !== 'play' || state.paused || typing(e)) return; const c = pressed(e, k => actionsOn(k).length); if (c !== e.code) { e.preventDefault(); pairs.set(e.code, c); name(e, c); } }, true);
  window.addEventListener('keyup', e => { const c = pairs.get(e.code); if (c) { pairs.delete(e.code); name(e, c); } }, true); window.addEventListener('blur', () => pairs.clear());
  // with Ctrl one of the game's keys, Ctrl+W is a step forward that closes the tab: in a fight the browser asks first
  window.addEventListener('beforeunload', e => { if (state.mode === 'play' && !state.paused && !state.attract && Object.values(KEY).some(c => /^(Control|Ctrl)/.test(c || ''))) e.preventDefault(); }); }
window.addEventListener('keydown', e => {
  setPadMode(false);
  // Tell us: F5 over a battle (instead of reloading it) is the watch, held to talk; with no watch worn, and from the pause, it opens the form, and again sends it. While that is open every other key is the form's
  if (e.code === 'F5' && !LT.on && tellOn() && !e.ctrlKey && (state.mode === 'play' || state.mode === 'pause' || state.mode === 'tell') && !state.watching) { e.preventDefault(); if (!e.repeat) { if (state.mode === 'tell') tellKey(); else if (state.mode === 'play' && worn()) wristDown(true); else tellUs(); } return; }
  if (state.mode === 'tell') { if (e.code === 'Escape' && !e.repeat) closeTell(); else if (e.target.tagName === 'TEXTAREA') leaveText(e); else if (!typing(e) || e.target.tagName === 'INPUT' && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) walkKeys(e); return; }
  if (MW.up && e.code === 'Escape') { e.preventDefault(); if (!e.repeat) MW.lower(); return; }
  if (e.code === KEY.watch && menuPhone() && !typing(e) && !keyShows(e) && !LT.on && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); if (!e.repeat) { Audio.init(); MW.show(); wrist.press(true); } return; } /* the watch's key over a menu: a tap is the list, or puts it away; held, you talk to it */
  if (wrist.menu && (MW.up || (state.mode === 'play' && !typing(e)))) { const n = /^Digit[1-9]$/.test(e.code) ? +e.code[5] : 0, to = arrowOf(e.code, KL.on && KEY_LOOKS[actionOf(e.code)] ? actionOf(e.code) : null), back = e.code === 'Backspace'; if (n || to || back || e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (to) phoneMove(...to); else if (!e.repeat) { if (back) wrist.back(); else if (n) wrist.pick(n - 1); else wrist.pick(); } return; } } // (Backspace is the right button's step back)
  if (state.mode === 'touchedit') { if (e.code === 'Escape' && !e.repeat) { closeKeysEdit(); } return; } // (before the fields' own rule: its slider is one)
  if (e.target.type === 'range' ? e.code !== 'ArrowLeft' && e.code !== 'ArrowRight' && walkKeys(e) : e.target.tagName === 'INPUT' && (e.code === 'ArrowUp' || e.code === 'ArrowDown') && walkKeys(e)) return; // (left and right are the slider's, or the cursor's in a field; up and down mean nothing in one line, so they go on to the next row)
  if (e.target.tagName === 'TEXTAREA' && state.mode === 'settings') leaveText(e);
  if (typing(e)) { if (e.code === 'Escape' && state.mode === 'mp' && !e.repeat) { stepOut(e.target); return; } if (e.code === 'Escape' && LT.on) { e.target.blur(); return; } if (e.code === 'Escape' && state.mode === 'board' && !e.repeat) { board.back(); return; } if (e.code === 'Escape' && state.mode === 'settings' && !e.repeat) { e.target.blur(); closeSettings(); } return; } // the lobby's fields, a slider, a preset's name: Esc still backs out of Settings
  if (e.repeat) { if (keyShows(e)) { e.preventDefault(); return; } if (walkKeys(e)) return; if (state.mode === 'hudedit' && MENU_KEYS.includes(e.code) && HUDED.key(e) || PRESS.includes(e.code) && screens.includes(state.mode)) { e.preventDefault(); return; } /* (Enter held through one screen must not press the button lit on the next) */ if (LT.on && !e.ctrlKey && !e.metaKey || keyBound(e) || e.code === KEY.push || e.code === KEY.map || (e.code === KEY.last && state.mode === 'play')) e.preventDefault(); return; }
  if (e.code === 'Escape' && state.mode === 'settings' && settingsTab === 'keys' && settingsDev === 'combo' && COMBOS.up()) return;
  if (LT.on) { if (!e.metaKey && e.code !== 'F11' && e.code !== 'F12') e.preventDefault(); /* (F5 would load the page again, and the paused battle with it) */ if (e.code === 'Escape') { if (LT.arr) arrangeLive(false); else liveOff(); return; } if (LT.arr && HUDED.key(e)) return; { const on = actionsOn(e.code); if (on.length && on.every(id => LIVE_NOT.includes(id))) return; } }
  if (keyShows(e)) { e.preventDefault(); keyShown(e.code); return; } // the drawn keyboard says what the key you press does, and does not do it
  if (e.code === 'Escape' && (state.mode === 'help' || cardUp())) { closeHelp(); return; }
  if (state.mode === 'hudedit') { if (e.code === 'Escape') closeHudEdit(); else if (HUDED.key(e)) { keyMenu(); e.preventDefault(); } return; }
  if (e.code === 'Escape' && state.mode === 'news') { closeNews(); return; }
  if (e.code === 'Escape' && state.mode === 'get') { closeGet(); return; }
  if (e.code === 'Escape' && state.mode === 'credits') { closeCredits(); return; }
  if (e.code === 'Escape' && state.mode === 'board') { board.back(); return; }
  if (e.code === 'Escape' && state.mode === 'modes') { closeModes(); return; }
  if (e.code === 'Escape' && (state.mode === 'mp' || state.mode === 'end')) { e.preventDefault(); goBack(state.mode); return; }
  // the arrows walk every menu as the d-pad does; Enter and Space press the lit button on their own
  if (walkKeys(e)) return;
  if (keyBound(e)) { e.preventDefault(); if (KL.on) canvas.style.cursor = 'none'; } // without a mouse Tab, the arrows, / and ' are the game's: none of them moves the focus, scrolls or opens the browser's search (and the pointer, never locked, is out of the picture till it moves)
  if (state.mode === 'intro') { keys.add(e.code); skipIntro(); return; } // (the key is held: W pressed to skip the intro moves you the moment play starts, without a second press)
  // the tutorial's own keys, unless a key of the game's has been moved onto them: Enter skips (the first flight, or a step), the left arrow goes back a step
  if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'ArrowLeft') && state.mode === 'play' && state.training && !state.practice && (e.code === 'ArrowLeft' ? !actionOf(e.code) : enterDoes(e.code, 'skip'))) { e.preventDefault(); if (e.code === 'ArrowLeft') tutorialBack(); else tutorialSkip(); return; }
  if (e.code === 'Escape' && state.mode === 'play' && state.late && GH.on && !e.repeat) { flyBack(); return; } // a ghost who flew in from the title: Esc is the menu again, over the same battle
  if (e.code === 'Escape') { if (state.mode === 'play') togglePause(); else if (state.mode === 'settings') closeSettings(); else if (state.mode === 'pause' && !e.repeat && (state.watching || e.timeStamp - pausedAt > 100)) { if (state.watching) togglePause(false); else resumeGame(true); } return; }
  if (state.mode === 'pause' && !state.watching && !e.ctrlKey && !e.altKey && !e.metaKey) { // the pause menu: Enter and Space press the lit button (Resume), the arrows walk the buttons
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { if (!e.target.closest || !e.target.closest('button')) { e.preventDefault(); if (!e.repeat) resumeGame(false); } return; }
    const to = arrowOf(e.code, KL.on ? actionOf(e.code) : null), d = to ? to[0] + to[1] : 0;
    if (d) { e.preventDefault(); keyMenu(); const bs = [...$('pause').querySelectorAll('button')].filter(b => !b.hidden && b.offsetParent), at = bs.indexOf(document.activeElement); (bs[(at + d + bs.length) % bs.length] || bs[0]).focus(); return; }
  }
  // the network readout: Shift+N in a battle on a server, watching too. Offline the key is what it always was
  if (e.code === 'KeyN' && e.shiftKey && state.online && (state.mode === 'play' || state.mode === 'pause') && !comboFor('key', e.code, c => keys.has(c))) { e.preventDefault(); NS.on = !NS.on; netReadout(); return; }
  if (state.mode === 'play' && !state.paused && !state.watching && !GH.on && !WAIT.on) { const g = comboFor('key', e.code, c => keys.has(c) || comboKeys.has(c) || (e.ctrlKey && (c === 'ControlLeft' || c === 'ControlRight')) || e.altKey && c === 'AltLeft'); if (g) { e.preventDefault(); comboKeys.set(e.code, g.k); for (const c of g.key.slice(0, -1)) spareHeld(actionOf(c)); CB.start(g); return; } } // a combo's key does the combo and nothing else (and never the browser's own: Ctrl, Shift and C would open its inspector)
  if (ordersUp()) { const n = ORDER_KEYS().indexOf(e.code); if (n >= 0) { e.preventDefault(); ordersGive(n); return; } } // (the list is up: the numbers are its lines, not the weapons)
  // what this press does. A key with a few actions on it does those whose moment it is (keyshare.js), and the others stay out of it until it is let go
  const on = actionsOn(e.code).filter(id => !(LT.on && LIVE_NOT.includes(id))); let does = on;
  if (on.length > 1) { does = state.mode === 'play' && !state.watching ? pickOf(on, keyMoment) : on.filter(id => id === (on.includes('mute') ? 'mute' : on.includes('ghost') ? 'ghost' : on[0])); quiet.set(e.code, new Set(on.filter(id => !does.includes(id)))); } else quiet.delete(e.code);
  if (does.length > 1 && state.mode === 'play' && !state.paused && !state.watching) does = does.filter(id => { if (id === 'mute') toggleMute(); else if (id === 'view') thirdSwitch(); else if (id === 'map') $('mapbox').hidden = !$('mapbox').hidden; else if (id === 'mapRange') { SET.mapRange = nextRange(SET.mapRange); saveSettings(); $('mapbox').hidden = false; } else return true; return false; });
  const act = does[0] || null;
  if (act === 'mute') { toggleMute(); return; }
  if (act === 'restart' && (state.mode === 'play' || state.mode === 'pause') && !state.online) { e.preventDefault(); restartOnSpot(); return; } // (never the browser's: Backspace goes back nowhere in a page)
  if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && mayTalk() && enterDoes(e.code, 'talk')) { e.preventDefault(); deadSayOpen(); return; } // online, the dead talk (below)
  if (state.watching) { if (state.mode === 'play') { if (KL.on && KEY_LOOKS[act]) keyMouse(act, e); else watchKey(e); } return; } // nothing a key does here reaches the world
  if (act === 'help' && (state.mode === 'play' || state.mode === 'help')) { if (state.mode === 'help' || cardUp()) closeHelp(); else { openHelp('play'); helpDownT = e.timeStamp; } return; } // the key card: the battle goes on under it, and every other key still does what it does
  if (act === 'replay' && state.mode === 'play' && !e.repeat) { lkQuick(); return; }
  if (act === 'view' && state.mode === 'play' && !e.repeat) { thirdSwitch(); return; }
  if (act === 'map' && state.mode === 'play') { e.preventDefault(); $('mapbox').hidden = !$('mapbox').hidden; return; }
  // (a key held through the wait is held as play starts, as through an intro: W moves you then. No press of it is kept)
  // (the phone is no move: it opens over the wait too)
  if (WAIT.on && state.mode === 'play') { if (act) e.preventDefault(); if (act === 'watch') wristDown(); else keys.add(e.code); return; }
  if (act === 'mapRange' && state.mode === 'play') { SET.mapRange = nextRange(SET.mapRange); saveSettings(); $('mapbox').hidden = false; return; }
  if (act === 'ghost' && !e.repeat && FLY_FROM.includes(state.mode)) { e.preventDefault(); if (state.mode !== 'end' || performance.now() - endUp > 1500) flyIn(); return; } // (F picks up in play: a press left over from the battle is no wish to fly)
  // the ghost's key on the title, its menus or the end screen: into the battle behind them
  if (act === 'ghost' && !e.repeat && state.late && GH.on && state.mode === 'play') { e.preventDefault(); flyBack(); return; } // and again goes back to the menu, the battle going on behind it
  if (state.mode !== 'play' || state.paused) return;
  if (document.activeElement && document.activeElement.tagName === 'BUTTON') focusGame();
  keys.add(e.code); const s = mySoldier();
  dlog('key', { code: e.code, contact: s && s.contact && s.contact.kind, grab: s && s.grab, legs: s && s.fr.legs });
  if (act) e.preventDefault();
  if (behaveKey(e, act, s)) return; // the behaviour experiments (sbxbehave.js): only in a battle of your own, only the ones switched on
  if (inspectKey(e, act)) return; // Inspect, inside the ghost: its key, the shots on the numbers, filming
  if (act === 'ghost' && !e.repeat) { ghostOut(); return; }
  if (KL.on && MOUSE_ACTIONS.includes(act)) { keyMouse(act, e); return; }
  if (GH.on && does.some(id => GHOST_KEYS.includes(id))) { for (const id of does) if (GHOST_KEYS.includes(id)) ghostAct(id); return; }
  for (const id of does) keyDoes(id, e);
});
function keyDoes(act, e) {
  if (act === 'push') pushDown();
  if (act === 'tuck' && !e.repeat) toggleTuck();
  if (act === 'nade') throwNade();
  if (act === 'stow') stowHands();
  if (act === 'throw') bladeThrow();
  if (act === 'lineL') lineDown(-1);
  if (act === 'lineR') lineDown(1);
  if (act === 'use' && !e.repeat) useAction();
  if (act === 'last') drawLast();
  if (act === 'lay') layMine();
  if (act === 'detonate') setOffMines();
  if (act === 'cops' && !e.repeat) copsDown();
  if (SLOT_ACTIONS.includes(act)) drawSlot(SLOT_ACTIONS.indexOf(act) + 1);
  if (SQUAD_ACTIONS.includes(act)) { const n = SQUAD_ACTIONS.indexOf(act); P.selected = n === 5 ? 'all' : n; renderToons(); updateOrdersUI(); Audio.click(); }
  if (ORDER_ACTIONS.includes(act)) orderFromPlayer(act);
  if (act === 'orders') ordersKey();
  if (act === 'talk') { if (SET.voice || PT && PT.on()) talkDown(); else if (!isExtra('talk')) voiceByKey(); } // (a key he gave it turns Voice orders on; the one it comes with does nothing till they are)
  if (act === 'watch') { e.preventDefault(); if (!e.repeat) wristDown(); } // (the wheel's press is the kick; the watch's key brings the phone, whoever plays)
}
// the moments a shared key asks about
function keyMoment(when) { const s = mySoldier(); if (when === 'ghost') return GH.on; if (when === 'out') return GH.on || !!s && !isActive(s); if (!s) return false; if (when === 'near' && PLEAD.on) return true; /* (the guard at the cell: Use is what he says to him) */ bind(world);
  return when === 'near' ? s.mount != null || usableHere(s) || !!s.drives || carInReach(world, s) || s.sits != null || seatNear(world, s) != null || !!gorillaUseWord(world, s) : when === 'surface' ? !!world.minesOn && !!s.contact && s.mines > 0 : when === 'laid' ? !!world.minesOn && world.mines.some(m => m.owner === s.id) : when === 'blade' ? !s.stowed && s.hand === 'blade' : when === 'gun' ? !s.stowed && !!s.hand && s.hand !== 'blade' && s.hand !== 'grenade' : false; }
window.addEventListener('keyup', e => { if (comboKeys.has(e.code)) { CB.release(comboKeys.get(e.code)); comboKeys.delete(e.code); return; } keys.delete(e.code); behaveKeyUp(e); if (e.code === 'F5' || e.code === KEY.watch) wrist.release(); if (e.code === KEY.talk) talkUp(); if (means(e.code, 'cops')) copsUp(); if (e.code === KEY.help && cardUp() && e.timeStamp - helpDownT > CARD_HOLD) closeHelp(); // held to look, let go to put it away; a tap leaves it up
  if (KL.on) for (const id of MOUSE_ACTIONS) if (means(e.code, id)) { if (KEY_LOOKS[id]) KL.K.release(KEY_LOOKS[id], e.timeStamp); else if (id in KEY_BUTTON) buttonUp(KEY_BUTTON[id], e.timeStamp); }
  if (means(e.code, 'lineL')) lineUp(-1); if (means(e.code, 'lineR')) lineUp(1); if (means(e.code, 'tuck')) tuckUp(); if (means(e.code, 'push')) { pushUp(); if (state.mode === 'play') e.preventDefault(); } });
// (the button's let-go is missed too while the window is away: drag-look and a watcher's press stop here, or the view goes on turning)
window.addEventListener('blur', () => { comboKeys.clear(); P.kickAt = null; behaveLetGo(); wrist.release(true); talkUp(); copsUp(true); keys.clear(); tuckUp(); P.charge = null; P.bladeHold = null; P.scope = false; P.aimAt = null; mouseDown = false; V.press = null; releaseTouch(); });
function focusGame() { try { if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur(); canvas.focus({ preventScroll: true }); } catch (err) { } }

// pointer lock, with graceful fallback to drag-look
let mouseDown = false, mouseFire = false, lastMX = 0, lastMY = 0; // mouseFire: the left button is down on the play, from its press to its let-go
/* a mouse button pressed or let go in play, by its number (0 the left, 1 the wheel, 2 the right), t its event's time: the button itself, or the key that stands for it when he plays without a mouse. What came of it: 'watch', 'ghost' or 'rope' when one of those took the press */
function buttonDown(b, t) {
  if (b === 0 && OL.at >= 0 && ordersUp()) { ordersGive(OL.at); return 'watch'; } // the line the wheel lit; with none lit a click is a shot, as ever
  if (wrist.free && b === 0) { wrist.press(); return 'watch'; } // a note taken with both hands free: the click sends it
  if (wrist.menu && b !== 1) { if (b === 0) { Audio.click(); watchPick(); } else wrist.back(); return 'watch'; } // raised with a menu on it, the buttons are the watch's: the right one goes back
  if (GH.on && b !== 1) { if (b === 0) ghostTakeHold(); else if (b === 2) ghostIce(); return 'ghost'; }
  if (behaveMouse(b)) return 'rope'; // free hands: the button is a rope (and the wheel press an experiment's)
  if (b === 0) { if (me() && !isActive(mySoldier())) pushDown(); else { playerFire(); mouseFire = true; } }
  if (b === 2) bladeDown(t);
  if (b === 1) kickDown();
  return '';
}
function buttonUp(b, t) { freeRopeUp(b); if (b === 0) { mouseFire = false; if (GH.on) ghostDrop(); } if (b === 2) bladeUp(t); if (b === 1) P.kickAt = null; }
canvas.addEventListener('mousedown', e => {
  Audio.init();
  if (state.mode === 'intro') { skipIntro(); return; }
  if (state.watching) { if (state.mode === 'play' && performance.now() - V.touchT > 700) { mouseDown = true; lastMX = e.clientX; lastMY = e.clientY; V.press = { x: e.clientX, y: e.clientY, far: false }; } return; } // a tap's made-up mouse events are not a second click
  if (state.mode !== 'play' || state.paused) return;
  if (!document.pointerLockElement && !isTouch && !KL.on) { // (asked again on every press, also while dragging to look: a browser refuses the mouse for a moment after Esc, and one refusal used to leave the whole visit on drag to look)
    try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { P.dragLook = true; $('lockhint').textContent = 'Drag to look · click to fire'; }); } catch (err) { P.dragLook = true; }
  }
  if (WAIT.on) { waitOver(); return; }
  const live = !!document.pointerLockElement || P.dragLook; if (e.button === 1) e.preventDefault();
  if (live || (wrist.free && e.button === 0)) { if (buttonDown(e.button, e.timeStamp) === 'watch') return; }
  if (e.button !== 1) { mouseDown = true; lastMX = e.clientX; lastMY = e.clientY; }
});
window.addEventListener('mouseup', e => { mouseDown = false; buttonUp(e.button, e.timeStamp); const pr = V.press; V.press = null; if (pr && !pr.far && e.button === 0 && state.watching && state.mode === 'play' && !V.free) cycleFollow(1); if (e.button === 1) wrist.release(); });
window.addEventListener('mousedown', () => setPadMode(false), true); window.addEventListener('touchstart', () => setPadMode(false), { capture: true, passive: true });
window.addEventListener('mousemove', e => {
  if (KL.on && (e.movementX || e.movementY)) { canvas.style.cursor = ''; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) KL.mouseAt = e.timeStamp; } // (moved, it is a mouse again: seen, a drag turns the view, and the aim help waits for the next look key)
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) { setPadMode(false); document.body.classList.remove('keymode'); } // a knocked desk is not a change of hands
  if (state.watching) { if (mouseDown && V.press) { V.press.far ||= Math.hypot(e.clientX - V.press.x, e.clientY - V.press.y) > 6; if (V.press.far) look((e.clientX - lastMX) * 2, (e.clientY - lastMY) * 2); lastMX = e.clientX; lastMY = e.clientY; } return; }
  if (document.pointerLockElement === canvas) look(e.movementX, e.movementY);
  else if (P.dragLook && mouseDown) { look((e.clientX - lastMX) * 2, (e.clientY - lastMY) * 2); lastMX = e.clientX; lastMY = e.clientY; }
});
// a finger on the picture or on a button of the battle starts a moment that waits, and is no press of that button; Pause stays Pause
window.addEventListener('touchstart', e => {
  if (!WAIT.on || state.mode !== 'play' || state.paused || !(e.target === canvas || e.target.closest('#touch,#tkPanel')) || e.target.closest('#tPause')) return;
  if (e.cancelable) e.preventDefault(); e.stopImmediatePropagation(); waitOver();
}, { capture: true, passive: false });
document.addEventListener('pointerlockchange', () => { const locked = document.pointerLockElement === canvas; if (locked) waitOver(); dlog('pointerlock', { locked }); if (locked && P.dragLook) { P.dragLook = false; $('lockhint').textContent = 'Click to play'; } /* a lock refused once (Esc then Resume too quickly) left drag-to-look on for good: locked again, the mouse looks again */ $('lockhint').hidden = locked || state.mode !== 'play' || isTouch || P.dragLook || input.pad || state.watching; if (!locked && state.mode === 'play' && !state.paused && !P.dragLook && !isTouch && !state.watching && !LT.on && performance.now() - FLYING.at > 1000) togglePause(true); if (LT.on) liveBar(); });
document.addEventListener('pointerlockerror', () => { dlog('pointerlockerror', {}); if (performance.now() < softLockUntil) { $('lockhint').hidden = state.mode !== 'play'; return; } P.dragLook = true; $('lockhint').textContent = 'Drag to look · click to fire'; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// touch: drag on the canvas to look; a stick to crawl; buttons for actions
const touchResets = [];
// let go of everything: a battle started, ended or paused, or the page went away. A finger still down has to press again
function releaseTouch() { keysLetGo(); touchFiring = touchGrab = touchReload = padReload = false; mouseFire = false; P.pendingFire = P.pendingGrab = false; P.charge = null; P.bladeHold = null; lineKeys = 0; P.pendingLine = 0; for (const k in RM) RM[k] = 0; for (const r of touchResets) r(); document.body.classList.remove('orders-open'); }
// a finger that turns the view. Another on the same element waits, and takes over from where it is when the first lifts; a cancelled touch (a system gesture, a notification) ends like a lifted one.
// Classic turns in a straight line; Two thumbs and Gestures by the thumb's curve and their own Look setting, a little slower over an enemy (touchlook.js lookMove)
function lookFinger(el) {
  const f = makeLookFinger();
  el.addEventListener('touchstart', e => { if (f.id == null || ![...e.touches].some(t => t.identifier === f.id)) lookTake(f, e.changedTouches[0], e.timeStamp); }, { passive: true });
  el.addEventListener('touchmove', e => { const c = TL.on !== 'classic'; for (const t of e.changedTouches) { const d = lookMove(f, t, e.timeStamp, { curve: c, sticky: c && TL.sight }); if (d) c ? look(d[0], d[1], SET.touchSens) : look(d[0], d[1]); } (e.cancelable && e.preventDefault()); }, { passive: false });
  const end = e => { for (const t of e.changedTouches) lookLift(f, t.identifier, e.targetTouches, e.timeStamp); };
  el.addEventListener('touchend', end, { passive: true }); el.addEventListener('touchcancel', end, { passive: true }); touchResets.push(() => { f.id = null; });
}
canvas.addEventListener('touchstart', e => { Audio.init(); if (state.mode === 'intro') skipIntro(); V.touchT = performance.now(); const t = e.changedTouches[0]; V.touch = state.watching && e.touches.length === 1 ? { id: t.identifier, x: t.clientX, y: t.clientY, at: e.timeStamp } : null; }, { passive: true });
// watching, a tap is the next soldier; a finger that travels or stays is a drag, which orbits
canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (V.touch && t.identifier === V.touch.id && Math.hypot(t.clientX - V.touch.x, t.clientY - V.touch.y) > 10) V.touch = null; }, { passive: true });
canvas.addEventListener('touchend', e => { V.touchT = performance.now(); const p = V.touch; V.touch = null; if (p && e.timeStamp - p.at < 350 && [...e.changedTouches].some(t => t.identifier === p.id) && state.watching && state.mode === 'play' && !V.free) cycleFollow(1); }, { passive: true });
// iOS only unlocks audio on a touchend or a click, and the battle's buttons swallow their own: this hears them first
for (const type of ['touchend', 'click']) window.addEventListener(type, () => Audio.init(), { capture: true, passive: true });
lookFinger(canvas);
// a button is down from its first finger to its last, whichever order they lift in
const HOLD = {}; // each button's own act, for a tile of More and a group to press (touchgroups.js)
const holdBtn = (id, down, up) => {
  const b = $(id); let on = false; HOLD[id] = { down, up };
  const lift = e => { if (!on || e.targetTouches.length) return; on = false; b.classList.remove('on'); up && up(e); };
  b.addEventListener('touchstart', e => { (e.cancelable && e.preventDefault()); if (on && e.targetTouches.length > e.changedTouches.length) return; on = true; b.classList.add('on'); down(e); }, { passive: false });
  b.addEventListener('touchend', e => { (e.cancelable && e.preventDefault()); lift(e); }, { passive: false }); b.addEventListener('touchcancel', lift);
  touchResets.push(() => { on = false; b.classList.remove('on'); });
};
// a tap between two sim steps still counts: the press queues one trigger pull, as a click does, and one step of Grab (a block member lets go on a fresh press)
holdBtn('tFire', () => { if (GH.on) { touchFiring = true; return; } if (me() && !isActive(mySoldier())) { pushDown(); return; } if (freeRope('tFire', 1)) return; touchFiring = true; playerFire(); }, () => { freeRopeUp('tFire'); touchFiring = false; });
for (const [id, icon] of [['tFire', 'tLineR'], ['tBlade', 'tLineL']]) $(id).style.setProperty('--kr', iconMask(icon)); // the symbol each wears while it is a rope (style.css .roped)
// a touch taken away by the system is not a release: no push, no throw
holdBtn('tPush', pushDown, e => { if (e.type === 'touchcancel') P.charge = null; else pushUp(); });
holdBtn('tGrab', () => { touchGrab = true; P.pendingGrab = true; }, () => { touchGrab = false; });
holdBtn('tReload', () => { touchReload = true; }, () => { touchReload = false; });
holdBtn('tBlade', e => { if (ghostAct('blade') || freeRope('tBlade', -1)) return; const s = mySoldier(); if (s && s.hand === 'grenade' && swapTap(s)) { P.bladeFrom = 'grenade'; drawLast(); } else bladeDown(e.timeStamp, false); }, e => { if (freeRopeUp('tBlade')) return; if (e.type === 'touchcancel') P.bladeHold = null; else if (P.bladeHold != null && (e.timeStamp - P.bladeHold) / 1000 < BLADE_HOLD && P.bladeFrom === 'blade' && swapTap(mySoldier())) { P.bladeHold = null; drawLast(); } else bladeUp(e.timeStamp); });
// a thumb on Fire, Blade, a rope or the one button can keep aiming: dragging on the button turns the view, as in any phone shooter (touchlook.js AIM_FROM)
for (const id of AIM_FROM) lookFinger($(id));
holdBtn('tLineL', () => ghostAct('lineL') || lineDown(-1), () => lineUp(-1)); holdBtn('tLineR', () => ghostAct('lineR') || lineDown(1), () => lineUp(1));
holdBtn('tTuck', () => ghostAct('tuck') || toggleTuck(), () => tuckUp());
holdBtn('tKick', () => kickDown(), () => { P.kickAt = null; }); // a tap is one foot, held it is both, as on the wheel
holdBtn('ghostOut', () => ghostOut()); // in somebody else's body: the way out of it
holdBtn('tStow', () => stowHands()); holdBtn('tNade', () => throwNade());
holdBtn('tUse', () => useAction());
holdBtn('tThrow', () => bladeThrow());
// the M24's scope on a phone: a tap puts the eye to it, another takes it away, so both thumbs stay free to aim and fire
holdBtn('tScope', () => { const s = mySoldier(); P.scope = !P.scope && state.mode === 'play' && !state.paused && canScope(s) ? 'toggle' : false; });
holdBtn('tOrders', () => document.body.classList.toggle('orders-open'));
holdBtn('tPause', () => togglePause());
/* the player's combos (combos.js): begun here by a key (keydown), a controller's button (padDoes) or a phone's, each a press of what the player could press himself. Fire, Grab and Reload are held beside a thumb's own, so letting a combo go never lets go of his */
const LIKE = { xGun: 1, xKnife: 2, xRifle: 3, xNades: 4, xPistol: 5, xShotgun: 6 }, comboKeys = new Map(), comboOrder = (kind, who) => { const was = P.selected; P.selected = who; orderFromPlayer(kind); P.selected = was; };
HOLD.xLast = { down: () => drawLast() }; for (const id in LIKE) HOLD[id] = { down: () => drawSlot(LIKE[id]) };
const COUNTED = ['tFire', 'tGrab', 'tReload'], CB = makeRunner({ able: id => !state.watching && !GH.on && !!canAct() && (id !== 'xWall' || wallAbleNow()) && (id !== 'xView' || viewAbleNow()), canOrder: () => !!me() && !world.arena, order: comboOrder,
  down: id => { if ((id === 'tFire' || id === 'tBlade') && freeRope('combo ' + id, id === 'tFire' ? 1 : -1)) return; if (COUNTED.includes(id)) { comboOn.set(id, (comboOn.get(id) || 0) + 1); if (id === 'tFire') playerFire(); if (id === 'tGrab') P.pendingGrab = true; } else if (id === 'tBlade') bladeDown(performance.now(), false); else HOLD[id].down({ type: 'touchstart', timeStamp: performance.now() }); },
  up: (id, cancelled) => { if (freeRopeUp('combo ' + id)) return; if (COUNTED.includes(id)) { const n = comboOn.get(id) - 1; if (n > 0) comboOn.set(id, n); else comboOn.delete(id); return; } if (id === 'tBlade') { if (cancelled) { P.bladeHold = null; P.aimAt = null; } else bladeUp(); } else if (HOLD[id].up) HOLD[id].up({ type: cancelled ? 'touchcancel' : 'touchend', timeStamp: performance.now() }); } });
// the ready combos' keys lie under the left hand: with the mouse in it, the right hand has its own for them (combos.js)
// the ready combos' keys lie under the left hand: with the mouse in it they are turned over with the rest (keys.js mirrorKey)
const chordOf = key => readyNow === LEFT_MOUSE && readyChord(key) ? key.map(mirrorKey) : key;
const comboFor = (dev, code, isHeld) => SET.touchKeys && SET.touchKeys.groups && SET.touchKeys.groups.length ? begunBy(cleanKeys(SET.touchKeys).groups.map(g => g.key ? { ...g, key: chordOf(g.key) } : g), dev, code, isHeld) : null;
// the first of two buttons, held: what letting it go would have done (a push, a throw, the next squad) is not done
const spareHeld = act => { if (act === 'push') P.charge = null; else if (act === 'blade') { P.bladeHold = null; P.aimAt = null; if (P.scope === 'hold') P.scope = false; } };
// More, and the player's combos: a panel that shows nothing until it is opened
HOLD.xScope = HOLD.tScope; HOLD.xWall = { down: () => wallPress(), up: () => { } }; HOLD.xView = { down: () => viewPress(), up: () => { } }; HOLD.xLay = { down: () => layMine() }; HOLD.xBoom = { down: () => setOffMines() }; HOLD.xThird = { down: () => thirdSwitch() }; HOLD.xCops = { down: () => copsDown(), up: () => copsUp() }; HOLD.xMap = { down: () => { $('mapbox').hidden = !$('mapbox').hidden; } };
const MORE = makeMore({ box: $('tkPanel'), canvas, get: () => SET.touchKeys, words: () => WORDS.set.keys, down: (id, e) => HOLD[id].down(e), up: (id, e) => { const u = HOLD[id].up; if (u) u(e); },
  canOrder: () => !!me() && !world.arena, order: comboOrder, run: g => { haptic(6); CB.start(g); }, release: (k, taken) => { if (taken) CB.stop(k); else CB.release(k); }, onOpen: () => document.body.classList.remove('orders-open') });
holdBtn('tAll', () => MORE.toggle('tAll')); for (const id of KEY_SLOTS) holdBtn(id, () => { const g = cleanKeys(SET.touchKeys).groups.find(q => q.k === slotOf(id)); if (g && g.all) { MORE.close(); haptic(6); CB.start(g); } else MORE.toggle(id); }, e => { if (e.type === 'touchcancel') CB.stop(slotOf(id)); else CB.release(slotOf(id)); }); touchResets.push(() => { MORE.close(); CB.stop(); });
// the stick is round and as big as it is drawn: the knob stops at the rim, and full speed is there. The first finger owns it, from the press
const STICK_DEAD = 0.12;
{
  const st = $('stick'), knob = st.querySelector('i'), ring = st.querySelector('b'); let sid = null, cx = 0, cy = 0, travel = 1, dead = STICK_DEAD;
  const place = () => { const r = st.getBoundingClientRect(); for (const el of [knob, ring]) { el.style.left = `${cx - r.left}px`; el.style.top = `${cy - r.top}px`; } };
  const aim = t => {
    if (TL.on !== 'classic') { const f = floatStick(t.clientX - cx, t.clientY - cy, travel, dead); if (f.ox || f.oy) { cx += f.ox; cy += f.oy; place(); } stickDir.x = f.x; stickDir.y = f.y; knob.style.transform = `translate(${f.kx}px,${f.ky}px)`; return; }
    const x = (t.clientX - cx) / travel, y = (t.clientY - cy) / travel, k = 1 / Math.max(1, Math.hypot(x, y)); [stickDir.x, stickDir.y] = padStick(x * k, y * k, STICK_DEAD); knob.style.transform = `translate(${x * k * travel}px,${y * k * travel}px)`; };
  const free = () => { sid = null; stickDir.x = stickDir.y = 0; knob.style.transform = knob.style.left = knob.style.top = ring.style.left = ring.style.top = ''; st.classList.remove('live'); };
  // Two thumbs and Gestures (touchlook.js): the stick is the left of the screen and comes to the thumb wherever it lands, and follows a thumb that runs past its rim; classic's is round and as big as it is drawn
  st.addEventListener('touchstart', e => { (e.cancelable && e.preventDefault()); if (sid != null && [...e.touches].some(t => t.identifier === sid)) return; const t = e.changedTouches[0]; sid = t.identifier; const r = st.getBoundingClientRect();
    if (TL.on !== 'classic') { const z = thumbSizes(innerWidth, innerHeight); cx = t.clientX; cy = t.clientY; travel = z.travel; dead = z.dead; place(); st.classList.add('live'); } else { cx = r.left + r.width / 2; cy = r.top + r.height / 2; travel = (r.width - knob.offsetWidth) / 2; } aim(t); }, { passive: false });
  st.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === sid) aim(t); (e.cancelable && e.preventDefault()); }, { passive: false });
  const end = e => { for (const t of e.changedTouches) if (t.identifier === sid) free(); };
  st.addEventListener('touchend', end); st.addEventListener('touchcancel', end); touchResets.push(free);
}
/* ---------- the phone's battle screen, three ways (touchlook.js, Settings > Keys; ?touch=a or ?touch=b for one visit) ----------
   Two thumbs ('a'): the stick, one button that is what matters now, and a More pill whose fan holds the rest. Gestures ('b'): the stick comes to the left thumb, the open screen reads taps,
   holds and double taps, the weapon strip a swipe, two fingers open the same fan. Both move the rarer buttons into the fan and give them back to their own places for classic, so every
   button keeps its own handlers. Out of your body (the ghost), in the lessons and watching, the screen is classic: their words name classic's buttons */
const FAN_IDS = ['tWeap', 'tBlade', 'tNade', 'tReload', 'tScope', 'tThrow', 'tUse', 'tLineL', 'tLineR', 'tTuck', 'tKick', 'tStow', 'tPush', 'tGrab', 'tFire', 'tOrders', 'tMap', 'tPause'];
const TL = { look: lookFor(location.search, SET), on: 'classic', act: 'fire', shown: '', held: null, sightT: 0, sight: false, T: makeTeach(store.get('teach', {})), teach: null, g: null, two: null, tap: null, rope: false, fan: false, fanT: 0, cutT: 0, k: -1 };
const haptic = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };
function applyLook() {
  const want = isTouch && TL.look !== 'classic' && !GH.on && !state.training && !state.first && !state.watching ? TL.look : 'classic';
  if (want === TL.on) return; TL.on = want; const b = document.body, fan = $('tFan'), box = $('touch');
  b.classList.toggle('tl-a', want === 'a'); b.classList.toggle('tl-b', want === 'b'); b.classList.remove('tmap', 'orders-open');
  for (const id of FAN_IDS) (want === 'classic' ? box : fan).append($(id));
  applyKeys(SET.touchKeys, want === 'classic'); fanOpen(false); TL.held = null; TL.shown = ''; $('tCtx').hidden = want !== 'a'; $('tMore').hidden = want === 'classic'; $('tWeap').hidden = $('tMap').hidden = want === 'classic'; $('tTeach').hidden = want !== 'b';
}
// the fan: open until a button in it is let go of, the pill or the screen is tapped, or six quiet seconds pass
function fanOpen(v) {
  TL.fan = !!v && TL.on !== 'classic'; $('tFan').hidden = !TL.fan; const m = $('tMore'); m.setAttribute('aria-expanded', String(TL.fan)); m.classList.toggle('on', TL.fan); document.body.classList.toggle('tfan', TL.fan);
  clearTimeout(TL.fanT); if (TL.fan) TL.fanT = setTimeout(() => fanOpen(false), 6000);
}
$('tFan').addEventListener('touchstart', () => { if (TL.fan) fanOpen(true); }, { passive: true });
$('tFan').addEventListener('touchend', e => { const b = e.target.closest('button'); if (!b || e.targetTouches.length) return; if (b.id === 'tWeap' || b.id === 'tMap') { fanOpen(true); return; } setTimeout(() => fanOpen(false), 120); }, { passive: true });
holdBtn('tMore', () => { haptic(4); fanOpen(!TL.fan); });
holdBtn('tWeap', () => { haptic(4); wheelWeapon(WHEEL.notch); });
holdBtn('tMap', () => { haptic(4); $('mapbox').hidden = false; document.body.classList.toggle('tmap'); });
// the one button: what it is is decided on the press and kept until the lift, so a thumb never finds its button has turned into another under it
const ACT_DOWN = { take: () => pushDown(), push: () => pushDown(), grab: () => { touchGrab = true; P.pendingGrab = true; }, use: () => useAction(), fire: () => { touchFiring = true; playerFire(); }, rope: () => { freeRope('tCtx', 1); }, none: () => { } };
const ACT_UP = { push: e => { if (e.type === 'touchcancel') P.charge = null; else pushUp(); }, grab: () => { touchGrab = false; }, fire: () => { touchFiring = false; }, rope: () => { freeRopeUp('tCtx'); } };
holdBtn('tCtx', () => { TL.held = TL.act; haptic(6); ACT_DOWN[TL.held](); }, e => { const a = TL.held; TL.held = null; if (ACT_UP[a]) ACT_UP[a](e); });
const ACT_ICON = {
  push: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3v18"/><path d="M8 12h12M15 7l5 5-5 5"/></svg>',
  grab: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11M10 11V4.5a1.5 1.5 0 0 1 3 0V11M13 11V5.5a1.5 1.5 0 0 1 3 0V12M16 12V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3.8 14a1.5 1.5 0 0 1 2.4-1.8L7 13.5"/></svg>',
  take: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.5" r="2.5"/><path d="M12 8.5v6.5M7 12.5l5-3 5 3M8.5 21l3.5-6 3.5 6"/></svg>',
  use: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M7.5 12h9"/></svg>',
  rope: iconSvg('tLineR'),
};
// an enemy close to the crosshair, in the clear: the one button fires then, wherever you are
const SIGHT_DEG = 9, SIGHT_M = 70;
function enemyInSight(s) {
  if (TP.on) aimEye(_ae); else camera.getWorldPosition(_ae); aimForward(_aa); const bc = Math.cos(SIGHT_DEG * Math.PI / 180); bind(world);
  for (const m of world.soldiers) { if (m.army.side === s.army.side || m.dormant || !isActive(m)) continue; _at.copy(m.pos).addScaledVector(m.up, 0.25).sub(_ae); const d = _at.length(); if (d > SIGHT_M || d < 0.5) continue; if (_at.dot(_aa) / d > bc && los(_ae, _at.add(_ae))) return true; }
  return false;
}
function ctxState(s, now) {
  const act = isActive(s); if (now - TL.sightT > 120) { TL.sightT = now; TL.sight = act && enemyInSight(s); }
  return { active: act, canTakeover: !act && !!me() && canTakeover(world, myPilot), contact: !!s.contact, grip: !!s.grab || !!s.absorb, kneesUp: kneesUp(s), legs: !!s.fr.legs, canLetGo: !!s.fr.legs && canLetGo(s), reach: HC.grab === 'near',
    target: TL.sight, armed: !!s.zombie || (!!s.hand && !s.fr.arms && !(s.carry && s.hand === 'blade')), use: !!gunOf(world, s) || P.atCrate || !!mountable(world, s), free: ropeHands(s) };
}
// every frame of a battle on a touch screen: the look in force, the one button's face, the weapon in the fan, the faint line
function lookTick(s) {
  applyLook(); if (TL.on === 'classic') return; const now = performance.now(), W = WORDS.touchLook;
  // the thumbs' sizes come from the screen (touchlook.js thumbSizes), and an enemy near the crosshair brakes the look a little in both
  { const k = innerWidth * 1e5 + innerHeight; if (k !== TL.size) { TL.size = k; const z = thumbSizes(innerWidth, innerHeight), b = document.body.style; b.setProperty('--ctx', `${z.btn}px`); b.setProperty('--ring', `${z.ring}px`); b.setProperty('--knob', `${z.knob}px`); } }
  if (TL.on === 'b' && now - TL.sightT > 120) { TL.sightT = now; TL.sight = isActive(s) && enemyInSight(s); }
  if (TL.on === 'a') {
    const act = TL.held || contextAct(ctxState(s, now)), cut = act === 'fire' && s.hand === 'blade', face = `${act}${cut ? 'c' : ''}${act === 'fire' ? s.hand || '' : ''}`, b = $('tCtx'); TL.act = act;
    if (face !== TL.shown) { TL.shown = face; b.className = `act-${act}`; b.firstChild.innerHTML = act === 'fire' ? weaponIcon(s.zombie ? 'blade' : s.hand || 'gun') : ACT_ICON[act] || ''; txt(b.lastChild, W.act[cut ? 'cut' : act] || ''); b.classList.toggle('off', act === 'none'); }
    const k = act === 'push' && TL.held === 'push' ? +chargeLevel().toFixed(2) : 0; if (k !== TL.k) { TL.k = k; b.style.setProperty('--k', k); }
  }
  { const has = isActive(s) ? kitOf(s, world) : [], i = has.indexOf(s.hand || s.handWas), nx = has.length > 1 ? has[(i + 1) % has.length] : null, w = $('tWeap'); w.hidden = !nx; if (nx && w.dataset.w !== nx) { w.dataset.w = nx; w.firstChild.innerHTML = weaponIcon(nx); } }
  if (TL.on === 'b') {
    const act = isActive(s), poss = { fire: act && !!s.hand, push: act && !!s.contact && !!(s.grab || s.absorb) && !kneesUp(s) && !s.fr.legs, rope: act && !s.contact && world.lines !== false && canLine(s), swap: act && !$('wstrip').hidden && $('wstrip').children.length > 1, more: act };
    const g = teachTick(TL.T, poss, now / 1000), el = $('tTeach');
    if (g !== TL.teach) { TL.teach = g; if (g) { el.textContent = W.teach[g]; store.set('teach', TL.T.seen); } el.classList.toggle('show', !!g); }
  }
}
const learnGesture = g => { if (TL.on !== 'b') return; learned(TL.T, g, performance.now() / 1000); store.set('teach', TL.T.seen); };
// a double tap ropes to where it landed: the view turns there first, as far as the screen says it is from the crosshair, and the rope goes where you look
function turnTo(x, y) {
  const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * camera.aspect, yaw = Math.atan((x / innerWidth * 2 - 1) * tx), pitch = Math.atan((1 - y / innerHeight * 2) * ty), k = LOOK_RAD * SET.sens * scopeLook(P.scopeK, P.aimK, P.aimZ);
  look(yaw / k, (SET.invert ? 1 : -1) * pitch / k);
}
// the gestures on the open screen. A finger that travels only looks (lookFinger does that); one that stays down past GESTURE.hold is a hold: on a surface the push coils, aimed by the same
// finger, and goes on the lift; anywhere else the hand reaches and holds what it meets. A short still finger is a tap: it fires, or lets go of a rope, or closes the fan; a tap close after a tap ropes
{
  const on = () => TL.on === 'b' && state.mode === 'play' && !state.paused && !state.watching;
  const holdNow = () => { const g = TL.g; if (!g || g.dead || g.dist > GESTURE.still || !on() || !me()) return; const s = mySoldier(); haptic(8);
    if (!isActive(s)) { pushDown(); g.hold = 'take'; } else if (s.contact && (s.grab || s.absorb || s.fr.legs)) { pushDown(); g.hold = 'push'; } else { touchGrab = true; P.pendingGrab = true; g.hold = 'grab'; } };
  const holdUp = (h, e) => { if (h === 'push') { if (e.type === 'touchcancel') P.charge = null; else { pushUp(); learnGesture('push'); } } else if (h === 'grab') touchGrab = false; };
  // a tap fires at once; with the blade in hand the cut waits out the double tap's moment (and a double takes back one not yet stepped), as a cut would cut the rope the second tap fires
  const tapFire = () => { if (me() && !isActive(mySoldier())) { pushDown(); return; } const s = mySoldier(); learnGesture('fire'); if (s.hand !== 'blade' && !s.zombie) { playerFire(); return; } clearTimeout(TL.cutT); TL.cutT = setTimeout(() => { if (on()) playerFire(); }, GESTURE.double); };
  canvas.addEventListener('touchstart', e => { if (!on()) return;
    // (a hold the timer started under a slow frame for a finger down less than a hold's time, by its own clock, is taken back: this is two fingers)
    if (e.touches.length === 2 && TL.g && TL.g.hold && TL.g.hold !== 'take' && e.timeStamp - TL.g.at < GESTURE.hold) { if (TL.g.hold === 'push') P.charge = null; else touchGrab = false; TL.g.hold = null; }
    if (e.touches.length === 2 && TL.g && !TL.g.hold) { TL.g.dead = true; clearTimeout(TL.g.timer); TL.two = { at: e.timeStamp, moved: false, pts: [...e.touches].map(t => [t.clientX, t.clientY]) }; return; }
    if (e.touches.length > 1 || TL.g) { if (TL.two) TL.two.moved = true; return; }
    const t = e.changedTouches[0]; TL.g = { id: t.identifier, x: t.clientX, y: t.clientY, at: e.timeStamp, dist: 0, hold: null, dead: false, timer: setTimeout(holdNow, GESTURE.hold) }; }, { passive: true });
  canvas.addEventListener('touchmove', e => { const g = TL.g; for (const t of e.changedTouches) { if (g && t.identifier === g.id) g.dist = Math.max(g.dist, Math.hypot(t.clientX - g.x, t.clientY - g.y)); } if (TL.two && TL.two.pts.some(([x, y]) => [...e.touches].every(t => Math.hypot(t.clientX - x, t.clientY - y) > GESTURE.still * 2))) TL.two.moved = true; }, { passive: true });
  canvas.addEventListener('touchend', e => {
    if (TL.two) { if (!e.touches.length) { if (!TL.two.moved && e.timeStamp - TL.two.at < 400 && on()) { haptic(6); fanOpen(!TL.fan); learnGesture('more'); } TL.two = null; TL.g = null; } return; }
    const g = TL.g, t = g && [...e.changedTouches].find(t => t.identifier === g.id); if (!t) return; clearTimeout(g.timer); TL.g = null; if (g.dead) return;
    // the finger's own times are the truth: a hold the timer started under a slow frame, for a finger that was down only a tap's time, is taken back and is a tap
    const kind = fingerKind({ ms: e.timeStamp - g.at, dist: g.dist });
    if (g.hold) { if (kind !== 'tap') { holdUp(g.hold, e); return; } if (g.hold === 'push') P.charge = null; else if (g.hold === 'grab') touchGrab = false; if (g.hold === 'take') return; }
    if (kind !== 'tap' || !on()) return;
    if (TL.fan) { fanOpen(false); return; }
    if (TL.rope) { lineUp(1); TL.rope = false; TL.tap = null; return; }
    const last = TL.tap; TL.tap = { at: e.timeStamp, x: t.clientX, y: t.clientY };
    if (last && isDouble(e.timeStamp - last.at, Math.hypot(t.clientX - last.x, t.clientY - last.y)) && isActive(mySoldier())) { TL.tap = null; clearTimeout(TL.cutT); if (mySoldier().hand === 'blade') P.pendingFire = false; turnTo(t.clientX, t.clientY); lineDown(1); TL.rope = true; haptic(10); learnGesture('rope'); return; }
    tapFire(); }, { passive: true });
  canvas.addEventListener('touchcancel', e => { const g = TL.g; TL.two = null; TL.g = null; if (!g) return; clearTimeout(g.timer); if (g.hold) holdUp(g.hold, e); }, { passive: true });
  // the weapon strip: a swipe up is the next weapon, down the one before; a tap on a weapon takes it
  let w = null; const ws = $('wstrip');
  ws.addEventListener('touchstart', e => { if (!on()) return; (e.cancelable && e.preventDefault()); const t = e.changedTouches[0]; w = { id: t.identifier, x: t.clientX, y: t.clientY, n: +(t.target.closest('[data-n]')?.dataset.n || 0) }; }, { passive: false });
  ws.addEventListener('touchend', e => { const t = w && [...e.changedTouches].find(t => t.identifier === w.id); if (!t) return; const dx = t.clientX - w.x, dy = t.clientY - w.y, d = swipeDir(dx, dy), n = w.n; w = null; if (d) { haptic(6); wheelWeapon(d * WHEEL.notch); learnGesture('swap'); } else if (n && Math.hypot(dx, dy) <= GESTURE.still) { haptic(4); drawSlot(n); } }, { passive: true });
  ws.addEventListener('touchcancel', () => { w = null; });
  touchResets.push(() => { const g = TL.g; if (g) clearTimeout(g.timer); clearTimeout(TL.cutT); TL.g = TL.two = TL.tap = null; TL.held = null; TL.rope = false; fanOpen(false); });
}
// the picker in Settings > Keys: three cards, each a little picture of its screen. What the address chose for this visit is what it shows
const tlookShow = () => renderLayouts();
// a layout is put on at the tap, and the picture beside it shows it. The player's own ones stay among the choices (layoutPick)
$('sTouchLook').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; Audio.click(); const v = b.dataset.v;
  if (isLook(v)) SET.touchLook = TL.look = v; else { SET.touchLook = TL.look = 'classic'; const p = layoutPick(SET.touchKeys, SET.touchMine, v, KEYED.vmin()); KEYED.set(p.keys); SET.touchMine = p.mine; }
  saveSettings(); applyLook(); keysOn(); });
tlookShow();
const pickToon = v => { P.selected = v === 'all' ? 'all' : +v; renderToons(); updateOrdersUI(); Audio.click(); };
const ordersPick = b => { if (b.id === 'tSay') dictateOpen(); else if (b.dataset.t) pickToon(b.dataset.t); else if (b.dataset.order) { orderFromPlayer(b.dataset.order); document.body.classList.remove('orders-open'); } };
$('orders').addEventListener('click', e => { const b = e.target.closest('button'); if (b) ordersPick(b); });
// the panel reads its fingers itself, not clicks, so a second finger's tap counts while the first is still aiming
{
  const held = new Map();
  $('orders').addEventListener('touchstart', e => { (e.cancelable && e.preventDefault()); for (const t of e.changedTouches) held.set(t.identifier, t.target.closest('button')); }, { passive: false });
  $('orders').addEventListener('touchend', e => { (e.cancelable && e.preventDefault()); for (const t of e.changedTouches) { const b = held.get(t.identifier); held.delete(t.identifier); if (b && document.elementFromPoint(t.clientX, t.clientY)?.closest('button') === b) ordersPick(b); } }, { passive: false });
  $('orders').addEventListener('touchcancel', e => { for (const t of e.changedTouches) held.delete(t.identifier); });
  touchResets.push(() => held.clear());
}
// a plain tap anywhere else closes the panel; a finger that travels or stays down is looking or fighting. Each finger counts alone, so a tap still closes it during a look drag
{
  const taps = new Map(), TAP_MS = 350, TAP_PX = 10;
  window.addEventListener('touchstart', e => { if (!document.body.classList.contains('orders-open')) return; for (const t of e.changedTouches) if (!t.target.closest('#orders,#tOrders,#toons')) taps.set(t.identifier, { x: t.clientX, y: t.clientY, at: e.timeStamp }); }, { capture: true, passive: true });
  window.addEventListener('touchmove', e => { for (const t of e.changedTouches) { const p = taps.get(t.identifier); if (p && Math.hypot(t.clientX - p.x, t.clientY - p.y) > TAP_PX) taps.delete(t.identifier); } }, { capture: true, passive: true });
  window.addEventListener('touchend', e => { for (const t of e.changedTouches) { const p = taps.get(t.identifier); taps.delete(t.identifier); if (p && e.timeStamp - p.at < TAP_MS) document.body.classList.remove('orders-open'); } }, { capture: true, passive: true });
  window.addEventListener('touchcancel', e => { for (const t of e.changedTouches) taps.delete(t.identifier); }, { capture: true, passive: true });
  touchResets.push(() => taps.clear());
}
$('toons').addEventListener('click', e => { const t = e.target.closest('.toon'); if (!t) return; pickToon(t.dataset.t); });
// gamepad: the left stick moves, the right one looks, and every button does what the player's map says (padmap.js, keys.js PAD_MAP)
const PAD_DEAD = 0.2, PAD_TURN = 2.8 / LOOK_RAD, PAD_PITCH = 0.7, PAD_GUARD = 110; // full stick: 2.8 rad/s across, less up and down
// a round dead zone, scaled so the stick starts from nothing at its edge instead of jumping to it
const padStick = (x, y, dead = PAD_DEAD) => { const m = Math.hypot(x, y); if (m < dead) return [0, 0]; const k = Math.min(1, (m - dead) / (1 - dead)) / m; return [x * k, y * k]; };
const padPrev = []; let padRest = null, padGrabOn = false, padGrabSpent = false;
// a trigger is read by its travel: a browser may call one pressed at a hair of a touch
const padDown = (gp, i) => { const b = gp.buttons[i]; return !!b && (i === 6 || i === 7 ? b.value > 0.3 : b.pressed || b.value > 0.5); };
function setPadMode(on) {
  if (DUO && DUO.hands() !== 'mouse') on = true; // (one of two on one machine who has no mouse: the other's hand on it changes nothing here)
  if (input.pad === on) return; input.pad = on; document.body.classList.toggle('padmode', on);
  renderOrderKeys(); settingWords(); if (!isTouch) document.querySelector('#introcard .skip').textContent = say(WORDS.intro.skip);
  if (state.mode === 'help' || cardUp()) renderHelp();
  if (state.mode === 'play' && !isTouch) $('lockhint').hidden = on || !!document.pointerLockElement || P.dragLook || state.watching;
  if (state.training && !tutorial.done && tutorial.steps && tutorial.steps[tutorial.step]) { tutorial.steps = tutorialSteps(); tutorialShow(); }
  if (!on && document.activeElement && document.activeElement.type === 'range') document.activeElement.blur(); // the arrow keys and Esc belong to the page again
}
/* ================= playing without a mouse ================= */
const KEY_LOOKS = { lookL: 'left', lookR: 'right', lookU: 'up', lookD: 'down', lookSlow: 'slow' }, KEY_BUTTON = { fire: 0, kick: 1, blade: 2 }, ROPE_SIDE = { lineL: -1, lineR: 1 };
// on when a ready keyboard was asked for and the key map still has keys to look with (never on a phone). The pointer is then never locked: P.dragLook says so to everything that waits for a click, and a mouse still turns the view by a drag and clicks as ever
function noMouseOn() {
  const was = KL.on; KL.on = !isTouch && (!DUO || DUO.far) && typeof SET.noMouse === 'string' && Object.hasOwn(KEYBOARDS, SET.noMouse) && !!(KEY.lookL && KEY.lookR && KEY.fire); keysLetGo();
  input.noMouse = KL.on; settingWords(); if (KL.on === was) return;
  P.dragLook = KL.on; canvas.style.cursor = ''; if (KL.on && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { } }
  $('lockhint').textContent = 'Click to play'; $('lockhint').hidden = KL.on || state.mode !== 'play' || isTouch || input.pad || state.watching || !!document.pointerLockElement;
}
// a ready keyboard by its name, or null: the mouse again, with the key map he had
function setNoMouse(name) { if (isTouch || name && !Object.hasOwn(KEYBOARDS, name)) return false; SET.noMouse = name || null; saveSettings(); readyKeys(!!name); return true; }
/* the ready keyboard his settings ask for (keys.js readyFor), or none: his own keys. Put on when that changes, or asked for again (again: the keys he moved on it go back) */
if (settleKeyboard(SET)) saveSettings();
let readyNow = isTouch ? null : readyFor(SET);
function readyKeys(again = false) { const to = isTouch ? null : readyFor(SET); if (to !== readyNow || again) { playKeys(to); readyNow = to; } noMouseOn(); renderKeymap(); renderOrderKeys(); }
function plainKeys() { readyNow = isTouch ? null : readyFor(SET); defaultKeys(readyNow); noMouseOn(); }
// is this press one of the game's keys, in play and on a ready keyboard (its keys may be the browser's search, / and ')? One with Ctrl, Alt or the system key held is the browser's
function keyBound(e) { return !!readyNow && (state.mode === 'play' || state.mode === 'intro') && !e.ctrlKey && !e.altKey && !e.metaKey && actionsOn(e.code).length > 0; }
// what the mouse does, on a key
function keyMouse(act, e) {
  const t = e.timeStamp; if (KEY_LOOKS[act]) { if (act !== 'lookSlow') KL.at = t; KL.K.press(KEY_LOOKS[act], t); }
  else if (act === 'turnBack') KL.K.turnRound(t); else if (act === 'levelView') KL.K.level(P.pitch, t); else buttonDown(KEY_BUTTON[act], t);
}
// no key is down any more, whatever the keyboard said last: the look stops
function keysLetGo() { KL.K.letGo(); }
// whose hands the keys are in: another screen, the pause, the chat, the watch, a replay, his body frozen or another one, and a key held through the change must be pressed again
const keysWho = s => `${state.mode} ${state.paused} ${state.watching} ${V.free} ${s ? s.id : ''} ${!!s && isActive(s)} ${GH.on} ${!!wrist.menu} ${MW.up} ${!!LK.play} ${typing({ target: document.activeElement })}`;
// once a frame: what the look keys turned, through the same look() as the mouse and the stick
function keyFrame(dt) {
  const s = mySoldier(), who = keysWho(s), now = performance.now(); if (who !== KL.who) { KL.who = who; keysLetGo(); return; }
  if (KL.K.moving) { const K = KL.K, o = K.step(now, SET.turnSpeed, scopeLook(P.scopeK, P.aimK, P.aimZ)); if (o.yaw || o.pitch) look(o.yaw / LOOK_RAD, -o.pitch / LOOK_RAD, 1, keyGuard(SET.turnSpeed, LOOK_RAD), [K.hand.yaw / LOOK_RAD, -K.hand.pitch / LOOK_RAD]); }
}
noMouseOn();
let padKeys = false, padSticks = false; // both sticks pressed just now, whatever the player made of them
const padMuted = new Set(); // buttons whose press was taken by something else (a menu on the watch, the lesson's Skip): nothing more until they are let go
function pollGamepad(dt) {
  const gps = DUO ? DUO.pads() : navigator.getGamepads ? [...(navigator.getGamepads() || [])].filter(g => g && g.connected) : [];
  const gp = gps.find(g => g.mapping === 'standard') || gps[0]; const had = pad.connected; pad.connected = !!gp; padKeys = !!DUO && !!gp && gp.id === 'keys'; input.padMap = padKeys ? KEYS_PAD : null;
  if (!gp) {
    PADDER.stop(); padMuted.clear();
    pad.lx = pad.ly = pad.rx = pad.ry = 0; pad.fire = false; padGrab = padGrabOn = padReload = false; padRest = null; padPrev.length = 0;
    // unplugged with your hands on it: nothing stays held, and the battle waits for you (two on one machine: duo.js stops them both)
    if (had && input.pad) { P.charge = null; P.bladeHold = null; if (state.mode === 'play' && !state.watching && !DUO) togglePause(true); setPadMode(false); }
    return;
  }
  // a device with no standard layout (some are not pads at all) may rest an axis at full tilt: such an axis is never read
  // (by id and slot: a browser may hand back a new object for the same pad on every read)
  if (!padRest || padRest.id !== gp.id || padRest.index !== gp.index) padRest = { id: gp.id, index: gp.index, off: gp.mapping === 'standard' ? [] : [...gp.axes].map(v => Math.abs(v) > 0.5) };
  const ax = i => padRest.off[i] ? 0 : gp.axes[i] || 0;
  const sw = SET.stickSwap && !padKeys ? 2 : 0; [pad.lx, pad.ly] = padStick(ax(sw), ax(sw + 1)); [pad.rx, pad.ry] = padStick(ax(2 - sw), ax(3 - sw));
  // every button's edge is taken in every mode, so a press that opened a screen is not read again as a press on the next one
  const waits = WAIT.on && state.mode === 'play' && !state.paused, isDown = i => padDown(gp, i), b = isDown, hit = i => b(i) && !padPrev[i], asked = (state.mode === 'settings' || LT.on) && PP.listening; PADDER.use(input.padMap || PAD_MAP);
  padSticks = padDown(gp, 10) && padDown(gp, 11) && !(padPrev[10] && padPrev[11]);
  let any = !!(pad.lx || pad.ly || pad.rx || pad.ry); for (let i = 0; i < gp.buttons.length; i++) if (padDown(gp, i) && !padPrev[i]) any = true;
  if (any) { input.ps = /054c|playstation|dualshock|dualsense/i.test(gp.id); setPadMode(true); }
  if (state.mode === 'intro') { if (hit(0) || hit(1) || hit(8) || hit(9)) skipIntro(); }
  // a moment that waits: a button starts it, and every button down then has to be let go before it does anything
  else if (waits) { if (hit(9)) togglePause(true); else if ([...gp.buttons.keys()].some(hit)) waitOver(); }
  else if (state.mode === 'play' && !asked) padPlay(isDown, hit, dt);
  else if (asked) { for (let i = 0; i < gp.buttons.length; i++) { if (hit(i)) PP.hear(i, true); else if (!b(i) && padPrev[i]) PP.hear(i, false); if (!PP.listening) break; } }
  else if (input.pad && state.mode === 'settings' && hit(1) && (KP.open || PP.open)) (PP.open ? PP : KP).back();
  else if (input.pad) padMenu(b, hit, dt);
  // out of a fight nothing of it stays held, and a button still down through the change does nothing until it is pressed again
  if (state.mode !== 'play' || state.paused || waits || asked) { PADDER.stop(isDown); padSettle(); }
  if (LT.on && any && settingsTab === 'keys' && settingsDev === 'key') showDev('pad'); // (tried with what is in your hands: its own drawing)
  const lit = settingsDev === 'pad' && (state.mode === 'settings' || LT.on); for (let i = 0; i < gp.buttons.length; i++) { const d = padDown(gp, i); if (lit && d !== !!padPrev[i]) for (const el of $('padPic').querySelectorAll(`[data-at="${i}"]`)) el.classList.toggle('down', d); padPrev[i] = d; if (!d) padMuted.delete(i); }
}
/* What a place on the map does, down and up. Each is what its key does (keyDoes), and the ones that are held are told of the let-go too. An action on two buttons is held till both are up */
const padDid = new Map(), padOn = new Map(), padFar = new Set(); // what each place was taken for as it went down; how many hold each action; buttons another was pressed with
const PADDER = makePad({
  down(p, ids) { const at = splitPlace(p).at, l = ids.length > 1 ? pickOf(ids, keyMoment) : ids; padDid.set(p, l); padFar.delete(at); for (const id of l) { const n = padOn.get(id) || 0; padOn.set(id, n + 1); if (!n) padDoes(id, at); } },
  up(p, ids, ms, cancelled) { const at = splitPlace(p).at; for (const id of padDid.get(p) || []) { const n = (padOn.get(id) || 1) - 1; if (n) padOn.set(id, n); else { padOn.delete(id); padUndoes(id, padFar.has(at) ? 1e4 : ms, cancelled); } } padDid.delete(p); },
  spare(i) { padFar.add(i); if (padOn.has('push')) P.charge = null; }, // (a guard held for a pair is no cut when it is let go, and a coiled push no push)
});
function padDoes(id, at) {
  if (isCombo(id)) { const g = allCombos().find(q => q.k === comboSlot(id)); if (g && g.c.length) CB.start(g); return; } if (LT.on && LIVE_NOT.includes(id)) return;
  const out = me() && !isActive(mySoldier()), stick = at === 10 || at === 11, now = performance.now(); // (out of the fight a stick's press is half of leaving the body, whatever else is on it)
  if (id === 'fire') { if (out) { if (!stick) pushDown(); } else if (!freeRope('RT', 1)) pad.fire = true; } // the trigger takes over a toonmate too, as the mouse does
  else if (id === 'blade') { if (!freeRope('LT', -1)) bladeDown(0); } else if (id === 'push') { if (!(out && stick)) pushDown(); } else if (id === 'grab') padGrabOn = true; else if (id === 'reload') padReload = true; else if (id === 'kick') kickDown();
  else if (id === 'watch') { if (wristHook.can()) { Audio.init(); wrist.tap(); } } else if (id === 'nade') { if (nadeCarried()) throwNade(); } else if (id === 'help') { if (cardUp()) closeHelp(); else openHelp('play'); } else if (id === 'view') thirdSwitch(); else if (id === 'mute') toggleMute(); else if (id === 'replay') lkQuick(); else if (id === 'ghost') { if (ghostMay()) ghostOut(); }
  else if (id === 'map') $('mapbox').hidden = !$('mapbox').hidden; else if (id === 'mapRange') { SET.mapRange = nextRange(SET.mapRange); saveSettings(); $('mapbox').hidden = false; } else if (id === 'restart') { if (!state.online) restartOnSpot(); }
  else if (id === 'squadNext') { P.selected = P.selected === 'all' ? 0 : P.selected === 4 ? 'all' : P.selected + 1; renderToons(); updateOrdersUI(); Audio.click(); } else if (id === 'talk') (SET.voice || PT && PT.on() ? talkDown : voiceByKey)(); else if (id === 'turnBack') KL.K.turnRound(now); else if (id === 'levelView') KL.K.level(P.pitch, now);
  else keyDoes(id, PAD_PRESS);
}
const PAD_PRESS = { repeat: false, preventDefault() { } };
function padUndoes(id, ms, cancelled) {
  if (isCombo(id)) { CB[cancelled ? 'stop' : 'release'](comboSlot(id)); return; }
  if (id === 'fire') { freeRopeUp('RT'); pad.fire = false; } else if (id === 'blade') { if (freeRopeUp('LT')) return; if (cancelled) { P.bladeHold = P.aimAt = null; if (P.scope === 'hold') P.scope = false; } else bladeUp(ms); }
  else if (id === 'push') { if (cancelled) P.charge = null; else pushUp(); } else if (id === 'grab') padGrabOn = false; else if (id === 'reload') padReload = false; else if (id === 'kick') P.kickAt = null; else if (id === 'tuck') tuckUp();
  else if (id === 'lineL') lineUp(-1); else if (id === 'lineR') lineUp(1); else if (id === 'talk') talkUp(); else if (id === 'watch') wrist.release(); else if (id === 'cops') copsUp(cancelled);
}
// Grab stays down through a throw or a kick: it asks for nothing more until it is pressed again, or what you just threw is back in your hands
function padSettle() { if (P.pendingPush) padGrabSpent = true; if (!padGrabOn) padGrabSpent = false; padGrab = padGrabOn && !padGrabSpent; }
// watching on a pad: the shoulders go through the soldiers, the right stick orbits or looks, the left flies, Y frees the camera, Back the players, Start the menu
function padWatch(hit, dt) {
  const r = Math.hypot(pad.rx, pad.ry) * PAD_TURN * dt; if (r) look(pad.rx * r, pad.ry * r * PAD_PITCH, SET.padLook);
  if (hit(4)) cycleFollow(-1); if (hit(5)) cycleFollow(1); if (hit(3)) toggleFree(); if (hit(8)) toggleWatchList(); if (hit(9)) togglePause(true);
}
// out of your body on a pad: Fire's button takes, Push's enters, the sword's freezes or thaws, Grab's is fast, Tuck's stops time, the d-pad is slower and back, faster, and up and down the hand's reach
function padGhost(b, hit, dt) {
  const r = Math.hypot(pad.rx, pad.ry) * PAD_TURN * dt; if (r) look(pad.rx * r, pad.ry * r * PAD_PITCH, SET.padLook); pad.fire = b(padButtonOf('fire', 7)); padGrab = b(padButtonOf('grab', 4)); padReload = false;
  for (const [i, act] of [[padButtonOf('push', 0), 'push'], [padButtonOf('tuck', 2), 'tuck'], [padButtonOf('blade', 6), 'blade'], [14, 'lineL'], [15, 'lineR']]) if (hit(i)) ghostAct(act); if (GH.hold) ghostReel(GH, (b(12) ? 12 : 0) * dt - (b(13) ? 12 : 0) * dt);
  if (hit(8)) { if (cardUp()) closeHelp(); else openHelp('play'); } else if (hit(9)) togglePause(true);
}
const PAD_WAYS = [[12, 0, -1], [13, 0, 1], [14, -1, 0], [15, 1, 0]];
function padPlay(isDown, hit, dt) {
  if (state.watching || GH.on) { PADDER.stop(isDown); padSettle(); return state.watching ? padWatch(hit, dt) : padGhost(isDown, hit, dt); }
  if (ghostMay() && padSticks) { PADDER.stop(isDown); padSettle(); ghostOut(); return; } // both sticks pressed: out of your body once it is out of the fight, and out of anybody else's. Nothing less does it: a move key or a stick still held from the fight made ghosts by mistake
  { const r = Math.hypot(pad.rx, pad.ry) * PAD_TURN * dt; if (r) look(pad.rx * r, pad.ry * r * PAD_PITCH, SET.padLook, PAD_GUARD); } // (a stick following him goes on turning: only one pushed most of the way over turns the guard)
  if (hit(9)) { togglePause(true); return; }
  // a list on the screen has the d-pad, A and B while it is up: the phone's, or the orders'
  const took = i => hit(i) && !!padMuted.add(i);
  if (wrist.menu) { for (const [i, dx, dy] of PAD_WAYS) if (took(i)) phoneMove(dx, dy); if (took(0)) wrist.pick(); else if (took(1)) wrist.back(); }
  else if (ordersUp()) { if (took(12)) ordersWheel(-40); if (took(13)) ordersWheel(40); if (OL.at >= 0 && took(0)) ordersGive(OL.at); else if (took(1)) ordersShut(); }
  else if (state.training && !state.practice && took(8)) tutorialSkip();
  PADDER.poll(i => isDown(i) && !padMuted.has(i), dt); padSettle();
}
/* the menus on a pad: the d-pad or left stick walks the buttons of the screen on show, A presses the lit one, B goes back, the right stick scrolls */
const PAD_BACK = { hudedit: ['hudDone'], touchedit: ['tkDone'], modes: ['modesBack'], settings: ['settingsClose'], help: ['helpClose'], news: ['newsClose'], get: ['getClose'], credits: ['creditsClose'], board: ['boardBack'], pause: ['resumeBtn'], tell: ['tellClose'], end: ['menuBtn'], mp: ['mpBack', 'mpDisconnect', 'mpLeave'] };
const padMenuAt = { screen: null, t: 0, i: -1, dir: '', next: 0, fresh: false }, END_WAIT = 600; // END_WAIT: the push button is mashed as a battle ends, so the end screen answers nothing until it has been seen
// Esc, one step back: the first of the screen's ways out that is there. From the end of a battle in a room that is the room
function goBack(id) { if (id === 'end') { if (performance.now() - padMenuAt.t < END_WAIT || padMenuAt.screen !== 'end') return; if (state.online) { padPress('retryBtn'); return; } } for (const n of PAD_BACK[id] || []) if ($(n) && shown($(n))) { padPress(n); return; } }
const shown = e => e.getClientRects().length > 0 && !e.disabled && (e.tagName === 'SUMMARY' || !e.closest('details:not([open])'));
function padItems(root) { return [...root.querySelectorAll('button,summary,input,.title-strip a[href],#get a[href]')].filter(shown); }
// what the keys walk: the pad's stops, and what only a keyboard has a use for, a text to write in and the Credits' links
function keyItems(root) { return [...root.querySelectorAll('button,summary,input,textarea,.title-strip a[href],#get a[href],.cr a[href]')].filter(shown); }
// what is lit as a screen opens: its main button, or the tab Settings is on
const mainOf = (root, items) => { const main = root.id === 'settings' ? root.querySelector('.set-tabs [aria-selected="true"]') : root.querySelector('[data-main]'); return items.includes(main) ? main : items.find(e => e.classList.contains('btn') && !e.classList.contains('ghost')) || items[0]; };
const MENU_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], PRESS = ['Enter', 'NumpadEnter', 'Space'], WALK_EVERY = 110; let walkedAt = 0; // WALK_EVERY: a key held walks no faster than this, ms
// a key that walks the screen on show: true when it was one. The pause and the editors have their own ways; a key being chosen, a battle tried under Settings and a shortcut are not for the menu
function walkKeys(e) {
  const id = state.mode; if (!screens.includes(id) || ['pause', 'hudedit', 'touchedit'].includes(id) || $(id).hidden || LT.on || KP.open && KP.listening || PP.listening || e.ctrlKey || e.altKey || e.metaKey) return false;
  const to = arrowOf(e.code, KL.on ? actionOf(e.code) : null); if (!to) return false; e.preventDefault();
  if (id === 'end' && (padMenuAt.screen !== 'end' || performance.now() - padMenuAt.t < END_WAIT) || e.repeat && (e.timeStamp - walkedAt < WALK_EVERY || !isTouch && !document.body.classList.contains('keymode'))) return true; walkedAt = e.timeStamp; keyMenu(); // (a key still held from the battle walks nothing)
  menuArrow(...to); return true;
}
// up on a text's first line, or down on its last, is a step out of it: the caret had nowhere to go (asked after the browser has moved it, so a long line that wraps counts as the lines it is seen on)
function leaveText(e) {
  if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown' || e.repeat || e.shiftKey || e.isComposing) return; const f = e.target, a = f.selectionStart, b = f.selectionEnd;
  setTimeout(() => { if (document.activeElement === f && f.selectionStart === a && f.selectionEnd === b) walkKeys(e); }, 0);
}
// out of a field he types in, onto the button after it (what he typed stays)
function stepOut(field) { const root = $(state.mode), items = keyItems(root).filter(e => e.tagName !== 'INPUT'); padMove(field, items, 0, 1); if (document.activeElement === field) mainOf(root, items).focus(); }
// which screen is on show, and since when: the lobby changes screens within one overlay
function menuView() {
  const id = screens.find(n => !$(n).hidden); if (!id) { padMenuAt.screen = null; return null; } const view = id === 'mp' ? ['mpConnect', 'mpLobby', 'mpRoom'].find(n => !$(n).hidden) : id;
  if (view !== padMenuAt.screen) { padMenuAt.screen = view; padMenuAt.t = performance.now(); padMenuAt.i = -1; padMenuAt.fresh = true; } return id;
}
const sigOf = e => e.id || ((e.parentElement && e.parentElement.closest('[id]')) || {}).id + JSON.stringify(e.dataset); // the same button after a redraw, wherever it now stands in the list
/* once a frame, while keys walk the menus (keymode): a screen that has just opened has a button lit, and one that a redraw took away is lit again in the same place. Nothing that has the focus loses it.
   Never for anybody else: Space is the push, so a button lit by itself as a battle ends was pressed by a player still pushing */
function menuLit() {
  const id = menuView(), keyed = document.body.classList.contains('keymode'); if (!id || !keyed) return;
  const root = $(id), cur = document.activeElement; if (cur && cur !== document.body && cur !== canvas) { if (root.contains(cur)) { padMenuAt.fresh = false; if (cur !== padMenuAt.cur) { padMenuAt.cur = cur; padMenuAt.sig = sigOf(cur); padMenuAt.i = keyItems(root).indexOf(cur); } } return; }
  if (id === 'end' && performance.now() - padMenuAt.t < END_WAIT || id === 'board' && padMenuAt.fresh && performance.now() - padMenuAt.t < 400 || padMenuAt.screen === 'mpRoom' && $('mpLeave').disabled) return; // (the board waits for its notes, to light a plus that is in sight then) // (a room's buttons wait too, lobby.js)
  const items = keyItems(root); if (!items.length) return; padMenuAt.fresh = false; (padMenuAt.i >= 0 ? items.find(e => sigOf(e) === padMenuAt.sig) || items[Math.min(padMenuAt.i, items.length - 1)] : id === 'board' && items.find(e => e.classList.contains('bd-add') && inSight(e)) || mainOf(root, items)).focus({ preventScroll: true });
}
const inSight = e => { const r = e.getBoundingClientRect(), on = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return !!on && e.contains(on); };
// the ring round what is lit (style.css) is for keys and a pad: a key that walks a menu brings it (never on a phone, whose keyboard is for its fields), the mouse and any key pressed in play take it away
function keyMenu() { if (!isTouch) document.body.classList.add('keymode'); }
addEventListener('keydown', () => { if (state.mode === 'play' || state.mode === 'intro') document.body.classList.remove('keymode'); }, true);
for (const t of ['mousedown', 'touchstart']) addEventListener(t, () => document.body.classList.remove('keymode'), { capture: true, passive: true });
// up and down on the title walk its menu in order
function menuArrow(dx, dy) {
  const root = $(state.mode), items = keyItems(root), cur = document.activeElement; if (!items.length) return;
  if (!root.contains(cur) || cur === root) { mainOf(root, items).focus(); return; }
  if (state.mode === 'title' && dx && !dy && (cur.id === 'modesBtn' || cur.id === 'mapBtn')) { stepPick(cur.id === 'mapBtn' ? 'map' : 'mode', dx > 0 ? 1 : -1); return; }
  if (!(state.mode === 'title' && titleStep(cur, items, dy))) padMove(cur, items, dx, dy);
}
// the title's walk, for the keys and the pad alike: the chooser is one row (Mode, with Map under it: left and right go to their arrows), and up from the strip is back into the menu at its last row, wherever the strip stands (bottom right on a short screen, under the icons in the corner)
function titleStep(cur, items, dy) {
  if (!dy) return false;
  const row = cur.closest('.choice'), list = items.filter(e => e.classList.contains('menu-item') || e.id === 'modesBtn' || e.id === 'mapBtn'), at = list.indexOf(row ? row.querySelector('.nm') : cur);
  if (dy < 0 && at < 0 && cur.closest('.title-strip') && list.length) { list[list.length - 1].focus(); return true; }
  if (at < 0 || (dy > 0 && at === list.length - 1)) return false; // down from the last row goes on to the strip
  list[Math.max(0, Math.min(list.length - 1, at + dy))].focus(); return true;
}
function padPress(id) { const e = $(id); if (e && shown(e)) e.click(); }
// what scrolls round it; on the key card the list beside its button
const scrollerOf = e => { for (let p = e; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return e.closest('.overlay,#tune,.keycard') || document.body; };
function padMove(cur, items, dx, dy) {
  if (cur.type === 'range' && dx) { cur.value = +cur.value + dx * +cur.step; cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = Infinity;
  for (const e of items) { if (e === cur) continue; const r = e.getBoundingClientRect();
    // how far along, centre to centre, and how far off the line: nothing at all if the two overlap sideways, so a stack of different widths walks in order
    const along = (r.left + r.width / 2 - ax) * dx + (r.top + r.height / 2 - ay) * dy, across = dx ? Math.max(0, r.top - a.bottom, a.top - r.bottom) : Math.max(0, r.left - a.right, a.left - r.right);
    if (along <= 0 || (dx && (dx > 0 ? r.left < a.right - 1 : r.right > a.left + 1)) || (dy && (dy > 0 ? r.top < a.bottom - 1 : r.bottom > a.top + 1))) continue;
    const sc = along + across * (dx ? 8 : 2.5) + /* (sideways is along its row while there is anything on it) */ ((dy > 0 || dx) && e.closest('.set-foot') && !cur.closest('.set-foot') ? 1e5 : 0); /* (Settings' foot is the last of it: down and across are the page's own while it has any) */ if (sc < bs) { bs = sc; best = e; } }
  // the pause on a short screen is one row (Resume beside the icons): up and down walk it too
  if (!best && dy && cur.closest('#pause')) { padMove(cur, items, dy, 0); return; }
  if (best) best.focus(); else if (dy) (input.pad && cur.closest('.overlay,#tune') || scrollerOf(cur)).scrollBy(0, dy * 140);
}
function padMenu(b, hit, dt) {
  const id = menuView(), t = performance.now(); if (!id) return;
  // the phone over a menu has the buttons while it is up; View brings it and puts it away (on the pause and the key card that button is the way back)
  if (MW.up && wrist.menu) { for (const [i, dx, dy] of PAD_WAYS) if (hit(i)) phoneMove(dx, dy); if (hit(0)) wrist.pick(); else if (hit(1)) wrist.back(); else if (hit(8)) MW.lower(); return; }
  if (hit(8) && id !== 'help' && id !== 'pause' && menuPhone()) { MW.raise(); return; }
  const root = $(id), items = padItems(root); if (!items.length) return;
  let cur = document.activeElement, at = items.indexOf(cur);
  // a redraw took the lit button away: the same place in the list. A new screen: its main button
  if (at < 0) { const main = id === 'settings' ? root.querySelector('.set-tabs [aria-selected="true"]') : root.querySelector('[data-main]') || items.find(e => e.classList.contains('btn') && !e.classList.contains('ghost')); at = padMenuAt.i >= 0 ? Math.min(padMenuAt.i, items.length - 1) : Math.max(0, items.indexOf(main)); cur = items[at]; cur.focus(); }
  padMenuAt.i = at;
  if (pad.ry) root.scrollBy(0, pad.ry * 24);
  const dy = (b(13) ? 1 : 0) - (b(12) ? 1 : 0) || (Math.abs(pad.ly) > 0.5 && Math.abs(pad.ly) >= Math.abs(pad.lx) ? Math.sign(pad.ly) : 0), dx = dy ? 0 : (b(15) ? 1 : 0) - (b(14) ? 1 : 0) || (Math.abs(pad.lx) > 0.5 ? Math.sign(pad.lx) : 0);
  const dir = dx || dy ? `${dx},${dy}` : '';
  const padStep = () => { if (!(id === 'title' && titleStep(cur, items, dy))) padMove(cur, items, dx, dy); };
  // held, it repeats; counted in capped frame time, so a slow frame cannot turn one tap into two steps
  if (dir !== padMenuAt.dir) { padMenuAt.dir = dir; padMenuAt.next = 0.38; if (dir) padStep(); } else if (dir && (padMenuAt.next -= dt) <= 0) { padMenuAt.next = 0.13; padStep(); }
  if (id === 'end' && t - padMenuAt.t < END_WAIT) return;
  if (id === 'pause' && state.watching && (hit(1) || hit(9))) { togglePause(false); return; } // no Resume on this menu
  if (hit(1) && id === 'settings' && settingsTab === 'keys' && settingsDev === 'combo' && COMBOS.up()) return;
  if (hit(1)) { if (KP.open) KP.close(); else for (const n of PAD_BACK[id] || []) padPress(n); return; }
  if ((hit(8) || hit(9)) && (id === 'help' || id === 'pause')) { padPress(PAD_BACK[id][0]); return; }
  if ((hit(0) || hit(9)) && cur.tagName !== 'INPUT') cur.click();
}

/* ================= HUD ================= */
const feed = $('feed');
function log(text, cls = '') { const said = gs(text), d = sameLine(feed.children, said, cls) || document.createElement('div'); d.said = said; d.kind = cls; d.textContent = said; d.className = cls; d.tick = world.tick; feed.appendChild(d); while (feed.children.length > FEED.most) feed.firstChild.remove(); // (a repeat renews its line, as the newest)
  clearTimeout(d.fades); clearTimeout(d.goes); d.fades = setTimeout(() => d.classList.add('fade'), FEED.fade); d.goes = setTimeout(() => d.remove(), FEED.gone); }
// the kill feed, top right: the last four, each fading after five seconds
function killLog(text, cls = '') { const kf = $('killfeed'); const d = document.createElement('div'); d.textContent = gs(text); d.className = cls; d.tick = world.tick; kf.appendChild(d); while (kf.children.length > 4) kf.firstChild.remove(); setTimeout(() => d.classList.add('fade'), 5000); setTimeout(() => d.remove(), 5600); }
/* the callouts (juice.js decides which a tick earns): one big word high over the crosshair for about 1.2 s, the newest over the last. Motion off, it appears and goes with no movement;
   a setting turns them off */
const CALLOUTS = createCallouts(), OUTS = createOutCauses(); let calloutT = 0; // OUTS: why each Out of the last batch happened, for the feed's line
function showCallout(k) { if (!SET.callouts || !WORDS.callout[k]) return; const el = $('callout'); el.textContent = WORDS.callout[k]; el.dataset.k = k; el.classList.remove('show'); el.classList.toggle('still', !SET.motion); void el.offsetWidth; el.classList.add('show'); el.hidden = false;
  clearTimeout(calloutT); calloutT = setTimeout(hideCallout, CALLOUT.ms); }
function hideCallout() { clearTimeout(calloutT); const el = $('callout'); el.classList.remove('show'); el.hidden = true; }
/* the whoosh of every blade sweeping near you (audio.js air*): a voice a swing, at most AIR_MOST at once (yours always among them, the farthest let go for it), its pitch and level
   written every frame from how fast the point moves: the arc's angle read each frame, its change over the time it took, times the blade's reach. Nothing allocated per frame */
const AIR = [], AIR_MOST = 4, AIR_FAR = 45, AIR_REACH = 2.5, TONE = { f: 0, q: 0, g: 0, sub: 0, sf: 0 };
function airOn(s) { if (!Audio.ready || (state.mode !== 'play' && state.mode !== 'outro')) return; for (const A of AIR) if (A.s === s) return; // a chained swing goes on in the same voice (airTrack starts it again from its new arc)
  camera.getWorldPosition(_cp); const d = _cp.distanceTo(s.pos); if (d > AIR_FAR) return;
  if (AIR.length >= AIR_MOST) { let far = -1, fd = d; for (let i = 0; i < AIR.length; i++) { const e = _cp.distanceTo(AIR[i].s.pos); if (e > fd && AIR[i].s !== mySoldier()) { fd = e; far = i; } } if (far < 0) return; Audio.airStop(AIR[far].h); AIR.splice(far, 1); }
  const h = Audio.airStart(); if (h) AIR.push({ s, h, t0: -1, th: 0, t: 0, v: 0 }); }
function airOff() { for (const A of AIR) Audio.airStop(A.h); AIR.length = 0; }
function bladeAir(now) {
  if (!AIR.length) return; camera.getWorldPosition(_cp);
  for (let i = AIR.length - 1; i >= 0; i--) { const A = AIR[i], s = A.s, a = s.arc;
    if (!a || state.paused || (state.mode !== 'play' && state.mode !== 'outro')) { Audio.airStop(A.h); AIR.splice(i, 1); continue; } // (a battle left for a menu: its blades go quiet)
    whooshTone(airTrack(A, a, now) * AIR_REACH, a.ang ? a.th / a.ang : 0.5, TONE); const d = _cp.distanceTo(s.pos), near = s === mySoldier() ? 1 : 0.8 * clamp(1 - d / AIR_FAR, 0, 1) ** 1.4;
    Audio.air(A.h, near, d > 1.5 ? panOf(s.pos) : 0, TONE); } }
function renderToons() {
  if (!world) return;
  const a = ourArmy(); let html = '';
  for (let t = 0; t < 5; t++) { const members = a.toons[t]; const alive = members.filter(isActive).length; const o = a.orders[t]; const sel = P.selected === t || P.selected === 'all';
    const here = mySoldier() && mySoldier().toon === t && members.length;
    html += `<div class="toon${sel ? ' sel' : ''}${here ? ' me' : ''}${alive === 0 && members.length ? ' dead' : ''}" data-t="${t}" role="button" tabindex="0" title="${here ? 'your squad' : 'squad ' + (t + 1)}"><b>${members.length ? alive : '–'}</b>sq ${t + 1}<i>${o && members.length ? (ORDER_NAMES[o.kind] || '').split(' ')[0] : ''}</i></div>`; }
  $('toons').innerHTML = html;
  for (const b of $('pickToons').children) b.classList.toggle('on', b.dataset.t === String(P.selected));
  $('selLabel').textContent = say(WORDS.hud.ordersTo, { n: P.selected === 'all' ? 0 : P.selected + 1, up: OL.until > 0 });
}
const gm = $('gatemark'), gd = $('gatedist');
function edgeClamp(pr, W, Hh, m) { let vx = pr.x, vy = pr.y; if (pr.z > 1) { vx = -vx; vy = -vy; } const ang = Math.atan2(vy, vx); const kx = Math.cos(ang), ky = Math.sin(ang); const sx = kx !== 0 ? (W / 2 - m) / Math.abs(kx) : Infinity, sy = ky !== 0 ? (Hh / 2 - m) / Math.abs(ky) : Infinity; const k = Math.min(sx, sy); return [W / 2 + kx * k, Hh / 2 - ky * k]; }
function placeMarker(el, worldPos, distEl, text) {
  const W = window.innerWidth, Hh = window.innerHeight; const pr = worldPos.clone().project(camera); let x = (pr.x + 1) / 2 * W, y = (1 - pr.y) / 2 * Hh;
  // (at the top edge it stands under the compass and the clock, at the bottom over the lines that say what happened, and on a phone clear of the buttons)
  if (pr.z > 1 || x < 0 || x > W || y < 0 || y > Hh) { [x, y] = edgeClamp(pr, W, Hh, 36); const mid = Math.abs(x - W / 2) < W * 0.24; if (!isTouch && mid) y = Math.max(y, 122); if (isTouch) { if (W < Hh) y = Math.min(y, Hh * 0.58); else if (y > Hh * 0.4) { x = clamp(x, W * 0.36, W * 0.58); y = Math.min(y, Hh * 0.78); } } else if (mid) y = Math.min(y, Hh - 158); el.classList.add('edge'); } else el.classList.remove('edge');
  sty(el, 'transform', `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%)`); txt(distEl, `${text} ${worldPos.distanceTo(mySoldier().pos).toFixed(0)} m`);
}
const compassEl = $('compass'); let compassW = 0; new ResizeObserver(l => { compassW = l[0].contentRect.width; }).observe(compassEl); // (asked for by the browser when it changes: reading it each time made the page be laid out again)
// the compass (compass.js): ticks that slide as you turn, and the gates, flags and squads on it, each with how far and whether it is over or under you. Written every frame; a label only when its words change
const CMP = { was: V3(), on: false, turn: 0, els: [], ticks: null, look: V3(), right: V3(), up: V3() };
function viewAxes() { cameraForward(CMP.look); CMP.right.set(1, 0, 0).applyQuaternion(camera.quaternion); CMP.up.set(0, 1, 0).applyQuaternion(camera.quaternion); }
function updateCompass() {
  const s = mySoldier(), W = compassW; viewAxes(); if (!W) return; // (no width: not shown, on a phone)
  if (CMP.on) CMP.turn = (CMP.turn + turned(CMP.was, CMP.look, CMP.right)) % (TICK * 60); CMP.on = true; CMP.was.copy(CMP.look);
  if (!CMP.ticks) { CMP.ticks = document.createElement('i'); CMP.ticks.className = 'ticks'; compassEl.append(CMP.ticks); } const px = W / 2 / SPAN, step = TICK * px;
  sty(CMP.ticks, 'backgroundSize', `${step.toFixed(2)}px 100%`); sty(CMP.ticks, 'backgroundPositionX', `${(((W / 2 - CMP.turn * px) % step + step) % step - step / 2).toFixed(1)}px`);
  const items = world.flags || world.sv || world.noGates || (world.arena && gravOn()) ? [] : [['Enemy gate', ENEMY_GATE, 'gate', 1], ['Own gate', OWN_GATE, 'own', 1]]; // flags and the fort replace the gates as landmarks; a fight in a room with gravity takes no gate, and some rooms have none
  if (world.flags && flagsOn(world)) { const mine = world.flags[mySide()]; items.push(['Their flag', world.flags[1 - mySide()].pos, 'gate', 1], [mine.state === 'home' ? 'Our flag' : 'Our flag (gone)', mine.pos, mine.state === 'home' ? 'own' : 'enemy', 1]); }
  if (world.sv && mySide() === 0) items.push(['Fort', world.stars[0].c, 'own', 1]);
  const mop = ourArmy().mopUp; if (mop && isActive(mop.enemy)) items.push(['Drifter', mop.enemy.pos, 'enemy', 1]);
  for (let t = 0; t < 5; t++) { const alive = ourArmy().toons[t].filter(m => !m.full && m !== s && (!world.arena || m.army.side === mySide())); if (alive.length) { const c = V3(); alive.forEach(m => c.add(m.pos)); c.divideScalar(alive.length); items.push([world.arena ? 'Team' : `S${t + 1}`, c, 'squad']); } }
  // (a label's width is counted, not measured: the type is one width a letter, 0.6 of its size and the spacing)
  const marks = placeMarks(items.map(([name, p, c, keep]) => { const B = bearing(_v2.subVectors(p, s.pos), CMP.look, CMP.right, CMP.up), t = `${name} ${Math.round(B.d)}${B.level > 0 ? ' \u25b2' : B.level < 0 ? ' \u25bc' : ''}`; return { t, c, b: B.b, w: t.length * 6.7 + 8, keep: !!keep }; }), W);
  for (let i = 0; i < Math.max(marks.length, CMP.els.length); i++) { const m = marks[i]; let e = CMP.els[i];
    if (!e) { e = { pip: document.createElement('i'), mk: document.createElement('span') }; compassEl.append(e.pip, e.mk); CMP.els.push(e); }
    const lab = !!m && m.row >= 0; if (e.pip.hidden !== !m) e.pip.hidden = !m; if (e.mk.hidden !== !lab) e.mk.hidden = !lab; if (!m) continue;
    cls(e.pip, `pip ${m.c}${m.end ? ' end' : ''}`); sty(e.pip, 'transform', `translateX(${m.x.toFixed(1)}px)${m.end ? ` rotate(${m.end * -90}deg)` : ''}`);
    if (lab) { cls(e.mk, `mk ${m.c}`); txt(e.mk, m.t); sty(e.mk, 'transform', `translate(${m.tx.toFixed(1)}px,${m.row * 13}px) translateX(-50%)`); } }
}
/* the tactical map (tacmap.js draws it): it turns with you unless Settings say fixed. Drawn every frame it is shown, so it turns as smoothly as the view. A room with gravity is wide and full of boxes: its
   footprint is painted once a world (worldLayer) and turned as one picture */
const mapC = $('map'), mapG = mapC.getContext('2d'), LAYER_PX = 1600, worldLayer = { stars: null, c: null, half: 0 };
const PART_COL = { bridge: '#a58358', building: '#9a8c78', roof: '#c98466', tower: '#dcd6c8', wall: '#cfc8b6' };
function groundLayer() {
  if (worldLayer.stars === world.stars) return worldLayer;
  const c = worldLayer.c || document.createElement('canvas'), half = Math.max(HX, H), k = LAYER_PX / (2 * half); c.width = c.height = LAYER_PX; const g = c.getContext('2d'); g.clearRect(0, 0, LAYER_PX, LAYER_PX);
  const box = st => g.fillRect((st.min.x + half) * k, (st.min.z + half) * k, (st.max.x - st.min.x) * k, (st.max.z - st.min.z) * k);
  for (const st of world.stars) { if (world.great && SIM_C.pastCity(st)) continue; g.fillStyle = PART_COL[st.part] || '#6d7a85'; if (st.min) box(st); }
  g.strokeStyle = '#8fa3b1'; g.lineWidth = Math.max(2, 2 * k * half / 150); g.strokeRect((half - HX) * k, 0, 2 * HX * k, LAYER_PX); // the map's edge
  return Object.assign(worldLayer, { stars: world.stars, c, half });
}
// (MAPF: the map's still layer and gradient (tacmap.js drawMap); when the last frames average over 20 ms the map is drawn every second frame, the view first)
const MAPF = { cache: {}, at: 0, avg: 16.7, odd: false };
/* the Open City's map is a model of the city (citymap.js) under the canvas. In the corner it stands round you; the phone's Map opens the whole of it beside the crosshair, for as long as it is open, and its row brings it
   nearer (range: that map's own reach, the whole each time it opens). A screen with no room beside the phone, and the watch in the world, have the flat map: they show the canvas alone */
const CMAP = { model: null, stars: null, range: 'room', F: null, rect: null, n: 0, me: V3() };
const cityModel = () => (state.mode === 'play' || state.mode === 'pause') && world.map === 'opencity' && gravOn();
const roomForBig = () => cityModel() && !isTouch && innerWidth >= 1000, modelBig = () => roomForBig() && mapOnWatch();
const modelShown = () => modelBig() || cityModel() && !$('mapbox').hidden && mapShown && !mapOnWatch() && !watchInView();
// what the canvas wears while a model is under it. Asked at every picture and not only when the map is painted: the map may be hidden, the battle left or the game paused before it is painted again
function dressMap(solid, big) {
  if (!big) CMAP.range = 'room'; if (!solid) CMAP.F = null; if (mapC.classList.contains('solid') === solid && $('mapbox').classList.contains('big') === big) return;
  mapC.classList.toggle('solid', solid); $('mapbox').classList.toggle('big', big); mapC.width = mapC.height = big ? 1000 : 400; CMAP.rect = null; MAPF.cache.grad = MAPF.cache.key = null; }
function drawModel(renderer) {
  const on = modelShown(); if (!on) { dressMap(false, false); return; } if (!CMAP.F) return;
  if (CMAP.stars !== world.stars) { if (CMAP.model) CMAP.model.dispose(); CMAP.model = buildCityMap(world.stars); CMAP.stars = world.stars; }
  if (!CMAP.rect || CMAP.n++ % 10 === 0) CMAP.rect = getComputedStyle(mapC).visibility === 'hidden' ? { width: 0 } : mapC.getBoundingClientRect(); // (Inspect hides the HUD and leaves it its place)
  CMAP.model.draw(renderer, CMAP.F, CMAP.rect, CMAP.me); }
setOverlay(drawModel);
function updateMap() {
  if (($('mapbox').hidden || !mapShown) && !mapOnWatch() && !watchInView()) { CMAP.F = null; return; } const s = mySoldier(); if (!s) return;
  const solid = modelShown(), big = modelBig(); dressMap(solid, big);
  const t = performance.now(), dt = MAPF.at ? Math.min(t - MAPF.at, 200) : 16.7; MAPF.at = t; MAPF.avg += (dt - MAPF.avg) * 0.1; MAPF.odd = !MAPF.odd; if (MAPF.avg > 20 && MAPF.odd) return;
  viewAxes();
  const grav = gravOn(), foe = world.armies.find(a => a.side !== mySide()), mop = ourArmy().mopUp, noGates = world.flags || world.sv || world.noGates || (world.arena && grav);
  const F = drawMap(mapG, mapC.width, { solid, big, places: solid ? cityPlaces() : null, world, me: onTheMap(GH.on ? ghostOnMap(s) : s), side: mySide(), look: CMP.look, right: CMP.right, up: CMP.up, turn: !!SET.mapTurn, range: big ? CMAP.range : SET.mapRange, half: world.round ? SPHERE_R : Math.max(HX, H), ball: SPHERE_R, hy: HY, round: !!world.round, grav,
    fov: 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), layer: grav && !solid ? groundLayer() : null, legs: grav ? '#f08a7c' : '#bfe4fa', mop: mop && isActive(mop.enemy) ? mop.enemy : null,
    gates: noGates ? [] : [[ENEMY_GATE, '#' + (foe ? foe.color : 0xc8431f).toString(16).padStart(6, '0')], [OWN_GATE, '#' + ourArmy().color.toString(16).padStart(6, '0')]] }, MAPF.cache);
  CMAP.F = solid ? F : null; CMAP.me.copy(onTheMap(GH.on ? ghostOnMap(s) : s).pos);
  const k = say(WORDS.hud.mapRange, { range: RANGES.includes(SET.mapRange) ? SET.mapRange : 'mid' }); txt($('mapK'), k);
}
// the city's map ends where the city does: one who is past that on the land of the Great Tree, or up in it, is shown at its edge (greatlook.js)
const onTheMap = s => world.great && (s.pos.x > HX - 2 || s.pos.y > HY) ? Object.create(s, { pos: { value: V3().copy(onMapOf(s.pos)) }, rpos: { value: null } }) : s;
// the doors of the giant buildings, and the police's car where it stands
const cityPlaces = () => [...(world.halls ? SIM_C.OPEN.halls.map(h => [{ x: h.at[0], y: SIM_C.OPEN.floor + 4, z: h.at[1] - h.side[1] }, '#9fdcff', 'gate']) : []), ...(world.car ? [[world.car.pos, '#f4f8ff', 'ball']] : [])];
let mapShown = true; new ResizeObserver(l => { mapShown = l[0].contentRect.width > 0; }).observe(mapC);
/* the rounds you have left (roundsview.js): the count large, a magazine drawn for each spare, filled to what is in it, and a change as it goes. The weapon in your hand's, or the firearm's you carry, dimmed */
function updateRounds(s) {
  const el = $('rounds'), am = !s.zombie && s.am && !gunOf(world, s) ? s.am : null, k = am && am[s.hand] ? s.hand : null, A = k && carries(world, k, s) ? am[k] : null; el.hidden = !A;
  if (A) { const inHand = s.hand === k, at = inHand && s.rlK === k ? changeAt(s) : null, v = roundsView(k, A, { at, plan: at != null ? changePlan(k, s.rlD) : null, drop: !!s.rlD, topping: inHand && !!s.topping }), W = WORDS.arm.ammo;
    const word = v.word ? say(W.stage[v.word]) : '', sig = `${k}${v.n}|${v.f}|${v.mags.map(m => m.n)}|${word}|${inHand}`;
    if (el.dataset.t !== sig) { el.dataset.t = sig; cls(el, `hud-box ${k} ${v.tone}${inHand ? '' : ' away'}${at != null ? ' change' : ''}`); txt($('rdN'), v.n ?? 0); $('rdGun').innerHTML = weaponIcon(k); $('rdWord').innerHTML = word;
      $('rdCur').innerHTML = magDraw(v.f, v.n == null ? 'out' : v.tone, v.cap); $('rdMags').innerHTML = k === 'shotgun' ? v.mags.map(() => shellDraw()).join('') : v.mags.map(m => magDraw(m.f, m.tone, v.cap)).join(''); txt($('rdTotal'), world.ammo == null ? '\u221e' : k === 'shotgun' ? `${v.total} ${v.total === 1 ? 'shell' : 'shells'}` : W.spare({ n: v.total, mags: v.mags.length })); }
    const sgU = k === 'shotgun' && inHand && s.rlK === 'shotgun' && s.rl > 0 ? Math.max(0, Math.min(1, 1 - s.rl / ((s.sgStage === 'open' ? SIM_C.AMMO.shotgun.open : s.sgStage === 'shell' ? SIM_C.AMMO.shotgun.shell : SIM_C.AMMO.shotgun.close) || 1))) : null;
           $('rdBar').style.transform = `scaleX(${(sgU != null ? sgU : v.u).toFixed(3)})`; }
  // (a phone has no panel: its Reload button carries the count)
  const b = $('tReload'); b.hidden = !A || !isActive(s); b.classList.toggle('on', !!A && (s.rl > 0 || !!s.topping)); if (A) txt(b.lastChild, `${A.in} | ${world.ammo == null ? '\u221e' : A.sp.join(' \u00b7 ') || '0'}`);
}
const magDraw = (f, tone, cap) => `<i class="mag ${tone}" style="--f:${f.toFixed(3)};--cap:${cap}"><u></u></i>`, shellDraw = () => '<i class="shell"></i>';

// aiming aids: who is under the crosshair and which part you would hit; where a push or a drift ends
const _eye = V3(), _aim = V3(), _hitP = V3(), _pv = V3();
function updateAim(dt = 0) {
  const s = mySoldier(), out = !isActive(s);
  // in a grip the view is stepped back: the aim is still from the eye
  aimEye(_eye); aimForward(_aim);
  // target readout
  const tg = $('target'), cross = $('cross');
  const c = out ? { hit: null } : probe(world, _eye, _aim, myPilot); thirdCross(s, c);
  if (c.hit && c.t < 90) {
    const friend = c.hit.army === s.army; _hitP.copy(_eye).addScaledVector(_aim, c.t);
    const zone = zoneAlong(c.hit, _hitP, _aim), state_ = c.hit.orb ? (c.hit.full ? 'lit' : 'dark') : c.hit.full ? 'frozen' : zone + (c.hit.fr[zone] ? ' · shielded' : '');
    cls(tg, friend ? 'friend' : 'enemy'); const told = `<b>${c.hit.orb ? 'Target' : esc(label(c.hit))}</b> · ${c.t.toFixed(0)} m · ${friend ? 'friendly' : gs(state_)}`; if (told !== tg.told) tg.innerHTML = tg.told = told; tg.hidden = false;
    cross.classList.toggle('enemy', !friend && !c.hit.full); cross.classList.toggle('friend', friend);
  } else { tg.hidden = true; cross.classList.remove('enemy', 'friend'); }
  cross.classList.toggle('braced', !out && braceK(world, s) >= 1); cross.classList.toggle('bracing', !out && braceK(world, s) > 0 && braceK(world, s) < 1); // the brace draft: a steady ring once both hands are on it
  { const bl = out ? 0 : boltOf(s), be = $('bolt'); be.classList.toggle('on', bl > 0); if (bl > 0) be.style.setProperty('--c', bl.toFixed(3)); }
  if (!out) { const px = Math.tan((s.hand === 'shotgun' ? shotgunSpread(world, s, P.aimK || 0) / 2 : s.hand === 'm24' ? m24Spread(world, s) : pilotSpread(s) * (s.hand === 'gun' ? 1 - 0.45 * (P.aimK || 0) : 1)) * 2 * Math.PI / 180) / Math.tan(camera.fov * Math.PI / 360) * innerHeight / 2; cross.style.setProperty('--spread', `${Math.round(px * 2)}px`); $('strikecue').style.setProperty('--spread', `${Math.round(px * 2)}px`); }
  // push / drift preview
  const ch = $('charge'), eta = $('eta'), coil = coils(s); const lvl = coil ? chargeLevel() : 0;
  ch.classList.toggle('on', coil); ch.classList.toggle('full', lvl >= 1); ch.style.setProperty('--c', lvl.toFixed(3));
  if (coil && lvl >= 1 && !P.charge.full) { P.charge.full = true; Audio.click(); }
  if (out || !SET.preview) { showPreview(null); eta.hidden = true; return; }
  let speed = 0, warn = false, mode = '';
  const src = pushSource(world, myPilot);
  if (s.swing && !P.charge && s.vel.length() > 0.3) { _pv.copy(s.vel); mode = 'swing'; } // what letting go does: off along the tangent
  else if (src && !src.kick && !(jumpsHere(s) && !src.other) && (s.contact || P.charge) && !s.fr.legs && !kneesUp(s)) { // (frozen legs or knees up: a push goes nowhere, so none is drawn)
    // a surface, or (while coiling) another soldier within reach: they share the push
    pushExit(s, _aim, pushLegs(!src.other && wallKick(s), kicksNow(s) ? KICK_POWER : lvl, PUSH_MIN, PUSH_MAX), src.n, src.other || null, _pv);
    mode = P.charge ? 'push' : 'aim';
  } else if (!s.contact && s.vel.length() > 0.3) { _pv.copy(s.vel); mode = 'drift'; }
  if (!mode) { showPreview(null); eta.hidden = true; return; }
  speed = _pv.length(); _v.copy(_pv).divideScalar(speed);
  const t = Math.max(0, sweepEnv(s.pos, _v, R)); _hitP.copy(s.pos).addScaledVector(_v, t);
  const res = nearestSurface(_hitP, _n, R);
  const secs = t / speed; warn = secs > 12;
  // holding on and just looking: a quiet ring where a push would land you, before you commit to anything
  if (mode === 'aim') { showPreview(_v3.copy(s.pos), _hitP.addScaledVector(_n, -R + 0.02), _n, 0.25, false); eta.hidden = true; return; }
  showPreview(_v3.copy(s.pos).addScaledVector(s.up, 0.2), _hitP.addScaledVector(_n, -R + 0.02), _n, mode === 'drift' ? 0.35 : mode === 'swing' ? 0.8 : 0.65 + 0.35 * lvl, warn);
  if (world.gravity > 0) { eta.hidden = mode !== 'push'; eta.classList.remove('warn'); if (mode === 'push') txt(eta, `${speed.toFixed(0)} m/s`); return; } // a room with gravity: a flight there is no straight line, so no surface and no time is promised; a jump still says how fast
  eta.hidden = false; eta.classList.toggle('warn', warn);
  const catchHint = SET.autoCatch || world.gravity ? '' : say(WORDS.hud.catchHint);
  txt(eta, mode === 'swing' ? `let go: ${res.kind || 'wall'} in ${secs.toFixed(1)} s` : mode === 'drift' ? `${res.kind || 'wall'} in ${secs.toFixed(1)} s${catchHint}` : `${speed.toFixed(0)} m/s${src && src.kind === 'body' ? ' off ' + label(src.other) : ''} · ${res.kind || 'wall'} in ${secs.toFixed(1)} s`);
}

// what the objective box says in an arena: the rule, and how it stands right now
function arenaObjective() {
  const def = currentDef(), side = mySide(), w = world, open = w.def.scoreTo === Infinity; // a world whose limits were lifted (the sandbox's duel) says so
  if (w.arena === 'survival') {
    const sv = w.sv; if (side === 1) return ['Pull them apart', `Freeze every survivor. ${sv.wave ? `Wave ${sv.wave}` : 'The first wave is coming'}.`];
    return sv.phase === 'break' ? [`Wave ${sv.wave + 1} in ${Math.max(0, Math.ceil(sv.next - w.time))} s`, say(WORDS.hud.holdFort)] : [`Wave ${sv.wave} of ${def.waves}`, `${sv.left ?? '?'} Drifters left`];
  }
  if (w.arena === 'ctf') {
    const f = w.flags, st = x => x.state === 'home' ? 'home' : x.state === 'carried' ? `with ${x.carrier === mySoldier() ? 'you' : label(x.carrier)}` : 'drifting';
    return [`Captures ${w.score[side]} – ${w.score[1 - side]} · to ${def.scoreTo}`, `Their flag ${st(f[1 - side])} · yours ${st(f[side])}`];
  }
  if (gravOn()) { const a = { a: w.score[side], b: w.score[1 - side], to: open ? 0 : def.scoreTo, respawn: def.respawn, gates: mapGates(w.map) }; return [say(WORDS.downs.t, a), say(WORDS.downs.s, a)]; } // a room with gravity: no gate is taken there, and the score is in downs
  return [open ? 'No score to reach' : `First to ${def.scoreTo} freezes`, `${w.score[side]} – ${w.score[1 - side]} · back after ${def.respawn} s`];
}
let objTick = 0, trimT = 0;
// a text or a class written only when it has changed: writing the same one again makes the browser lay the page out again, every frame
const txt = (el, t) => { t = String(t); if (el.textContent !== t) el.textContent = t; }, cls = (el, c) => { if (el.className !== c) el.className = c; }, sty = (el, k, v) => { const c = el._st || (el._st = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } }; // written only when it changes: a style or a text set to what it already is still costs the page a look
function updateHud(dt) {
  const s = mySoldier(); if (!s) return;
  if (state.practice) { setObjective(WORDS.tutorial.practice, say(WORDS.tutorial.practiceCount, me().stats)); }
  if (world.arena) updateArenaHud(s, dt);
  else { txt($('clock'), fmtTime(world.def.endless ? world.time : Math.max(0, world.timeLimit - world.time))); txt($('cOurs'), countActive(world, mySide())); txt($('cEnemy'), countActive(world, 1 - mySide())); }
  const map = { sHead: 'head', sTorso: 'torso', sArmL: 'arms', sArmR: 'arms' };
  for (const id in map) $(id).classList.toggle('fz', s.fr[map[id]]);
  const legs = $('sLegs'); legs.classList.toggle('fz', s.fr.legs); legs.classList.toggle('tk', P.tucked && !s.fr.legs);
  legs.setAttribute('y', P.tucked ? '30' : '44'); legs.setAttribute('height', P.tucked ? '18' : '32');
  const grav = world.gravity > 0; // a room with gravity: the status rows say what is true there, and the two that speak of zero gravity change or go
  if (statusFlashT > 0) { statusFlashT -= dt; txt($('contactK'), statusMsg); txt($('contactV'), ''); }
  else { const spd = s.vel.length(); txt($('contactK'), 'Speed'); txt($('contactV'), spd.toFixed(1) + ' m/s'); }
  cls($('contactV'), s.contact ? '' : 'w'); $('cross').classList.toggle('contact', !!s.contact);
  if (s.trimming && s.trim > 0) { trimT -= dt; if (trimT <= 0) { trimT = 0.16; Audio.trimJet(0.65); } emit(_v.copy(s.pos).addScaledVector(s.up, -0.3), V3(), ICE, 0.1, 0.25, 2, 1.4); }
  // (under gravity no rope is counted: what runs out is the tank the ropes' pull burns, so the row shows that)
  { const lv = $('linesV'), k = lv.previousElementSibling, name = grav ? WORDS.grav.gas : 'Ropes'; if (k.textContent !== name) k.textContent = name;
    if (grav) { txt(lv, `${Math.round(clamp(s.gas / GRAV.gas, 0, 1) * 100)}%`); cls(lv, s.gas < 1 ? 'w' : ''); } else { txt(lv, world.lines === 'endless' ? WORDS.hud.endless : s.lines); cls(lv, s.lines ? '' : 'w'); } }
  { const on = !!s.whip && state.mode === 'play', chip = $('whipchip'); chip.hidden = !on; if (on) txt(chip.lastChild, Math.max(0, s.whip.until - world.time).toFixed(1)); }
  updateLineMarks(s, dt);
  updateStrikeCue(s);
  updateHint(s); updateHeld(s); updateGunHud(s); updateStrip(s); updateCrateHud(s);
  txt($('legsV'), s.fr.legs ? (world.blades.some(b => b.state === 'in' && b.in === s && b.part === 'legs') ? 'Sword in them' : gs('Frozen')) : P.tucked ? 'Tucked' : 'OK'); cls($('legsV'), s.fr.legs ? 'f' : '');
  if (isTouch) touchButtons(s);
  txt($('bladeV'), s.zombie ? 'Claws' : s.carry ? 'Flag in hand' : s.hold ? 'Carrying body' : handsFree(s) ? 'Hands free' : s.blade ? (s.hand === 'blade' ? 'In hand' : 'Away') : 'None'); cls($('bladeV'), s.blade || s.zombie || s.carry || handsFree(s) ? 'f' : 'w');
  // a phone's buttons go by what is carried (style.css body[data-arms]): in a mixed battle that is this suit's own loadout, not the room's
  if (isMixed(world) && s.arms && document.body.dataset.arms !== s.arms) document.body.dataset.arms = s.arms;
  // the weapon line: only where the loadout carries an M24 or grenades, and it says which, and how many
  { const k = kitLine(world, me(), s), row = $('kitRow'); row.hidden = !k || !!s.zombie; if (k) { const t = say(WORDS.arm.kit, k), v = $('kitV'); if (v.textContent !== t) { v.textContent = t; txt($('kitK'), WORDS.arm.kitLabel); } } }
  { const kind = carries(world, 'm24', s) ? 'm24' : grenadesOf(world, s) ? 'grenade' : null, row = $('armRow'), gun = gunOf(world, s); row.hidden = !gun && (!kind || !!s.zombie);
    if (gun) { const st = gunState(gun), t = say(WORDS.arm.mg.line, st), v = $('armV'); txt($('armK'), WORDS.arm.mg.label); if (v.textContent !== t) v.textContent = t; v.className = st.warn ? 'w' : 'f'; }
    else if (!row.hidden) { const t = kind === 'm24' ? say(WORDS.arm.m24, { inHand: s.hand === 'm24', bolt: boltOf(s) > 0, scoped: P.scopeK > SCOPE.ring }) : say(WORDS.arm.grenade, { n: s.grenades || 0, inHand: s.hand === 'grenade' }), v = $('armV');
      txt($('armK'), WORDS.arm.label[kind]); if (v.textContent !== t) v.textContent = t; v.className = kind === 'grenade' && !s.grenades ? 'w' : s.hand === kind ? 'f' : ''; } }
  // mines left, and how many of yours are in the room: only in a battle with them
  { const row = $('mineRow'); row.hidden = !world.minesOn || !!s.zombie; if (!row.hidden) { let laid = 0; for (const m of world.mines) if (m.owner === s.id) laid++; txt($('mineV'), say(WORDS.arm.mines.line, { n: s.mines || 0, laid })); cls($('mineV'), s.mines ? 'f' : laid ? '' : 'w'); } }
  updateRounds(s);
  const g = world.gates[mySide()];
  for (let i = 0; i < 4; i++) $('cn' + i).classList.toggle('on', g.corners[i]);
  const nOn = g.corners.filter(Boolean).length; txt($('ritualState'), g.armed ? 'Go through' : `${nOn} / 4`); $('ritual').classList.toggle('armed', g.armed);
  const em = $('enemymark'), mop = ourArmy().mopUp;
  if (world.arena) arenaMarkers(s);
  else {
    gm.classList.toggle('big', !!state.first); if (!$('gatemark').hidden) placeMarker(gm, ENEMY_GATE, gd, 'Gate');
    const guide = guideTarget(s); em.classList.toggle('big', !!guide); em.classList.toggle('star', !!guide && guide[2] === 'star');
    if (guide) { em.hidden = false; placeMarker(em, guide[0], $('enemydist'), guide[1]); }
    else if (mop && isActive(mop.enemy)) { em.hidden = false; placeMarker(em, mop.enemy.pos, $('enemydist'), 'Drifter'); } else em.hidden = true;
  }
  // out of the fight: the banner, and the way back in
  const out = !isActive(s); const fb = $('frozenbanner');
  fb.hidden = !out || GH.on; $('cross').hidden = out && !GH.on; if (out) $('strikecue').hidden = true;
  if (out) {
    txt(fb.firstChild, gs(s.full ? 'FROZEN' : 'ARMS FROZEN'));
    if (world.arena) {
      $('takeHint').hidden = true; const meter = $('frzMeter');
      if (s.respawnAt != null) { txt($('frzSmall'), 'back' + ` in ${Math.max(0, s.respawnAt - world.time).toFixed(1)} s`); meter.hidden = true; }
      else if (world.sv && !s.zombie) { txt($('frzSmall'), gs(s.reviveT > 0 ? 'a friend is thawing you' : 'a friend can thaw you')); meter.hidden = !(s.reviveT > 0); meter.firstChild.style.width = `${clamp(s.reviveT / REVIVE_TIME, 0, 1) * 100}%`; }
      else { txt($('frzSmall'), ''); meter.hidden = true; }
    } else {
      const ready = canTakeover(world, myPilot), next = ready && takeoverCandidates(world, myPilot)[0];
      $('takeHint').hidden = !next; if (next) txt($('takeHint'), say(WORDS.hud.takeOver, { who: label(next) }));
    }
  }
  updateAim(dt);
  updateCompass(); updateMap(); updateOrdersFold();
  let near = 0; for (const m of world.soldiers) if (m.army.side !== mySide() && isActive(m) && m.pos.distanceToSquared(s.pos) < 45 * 45) near++;
  Music.setTheme(themeFor(world));
  Music.setTension(clamp(0.2 + near * 0.07 + (s.fr.legs ? 0.1 : 0) + nOn * 0.1, 0, 1));
}

/* where a rope pressed now would catch: the crosshair lights, and the rope's mark (a ring in the world, drawn in frame()) sits on the spot. Looked up every few frames, since the room's geometry is the cost,
   and again at once when the aim turns or the eye moves enough that the mark would trail the crosshair. Gone the moment this suit cannot rope, and looked up afresh in another body */
const markLast = { set: false };
const _mk = V3(), MARK_AT = [V3(), V3()], HAND_AT = []; // (HAND_AT: where a rope to swing on would go from each free hand, handMarks)
function updateLineMarks(s, dt) {
  if (state.online) aimForward(s.aim);
  if (!isActive(s) || !canLine(s)) { P.lineAim = P.lineAim2 = null; markLast.set = false; }
  else { P.markT -= dt; if (P.markT <= 0 || P.markS !== s || aimMoved(markLast, s.pos, s.aim)) { P.markT = 0.1; P.markS = s; bind(world); const was = TP.on ? _mk.copy(s.aim) : null; if (was) aimForward(s.aim); if (world.mv && world.mv.rope.swing) { handMarks(d => pickAnchor(s, world, 0, d), d => !!ropeOn(s, d), HAND_AT); P.lineAim = HAND_AT[0] || null; P.lineAim2 = HAND_AT[1] || null; } else { P.lineAim = pickAnchor(s, world); P.lineAim2 = null; } if (was) s.aim.copy(was); keepAim(markLast, s.pos, s.aim); } // (from behind, the mark is where the rope would go if you pressed now, also while your feet have the aim)
  }
  if (P.lineAim && P.lineAim.body === s) P.lineAim = null; // (never on your own body)
  if (P.lineAim2 && P.lineAim2.body === s) P.lineAim2 = null;
  $('cross').classList.toggle('line', !!P.lineAim && !!SET.preview);
}
/* in a room with gravity, whether a swing started now could decide (strikecue.js): the crosshair turns to a ringed X, with a word beside it, while a foe in reach is closed on
   fast enough. Read every frame: a handful of bodies, no geometry */
function updateStrikeCue(s) {
  const c = isActive(s) && state.mode === 'play' && !state.watching ? strikeCue(world, s) : null, on = !!(c && c.on), el = $('strikecue');
  $('cross').classList.toggle('strike', on); el.hidden = !on;
  if (on) { const t = WORDS.cue[c.kind]; if (el.textContent !== t) el.textContent = t; }
}
/* the machine gun on the HUD. Beside a free one: a prompt with the action's key cap. On it: a panel that says it is yours, its heat as a bar, a jam as a word with its countdown,
   and the two controls that matter there. Not on one and within mgview.MARK metres of one: a marker on it, dimmed while somebody else has it */
const _gunAt = V3();
function updateGunHud(s) {
  const play = state.mode === 'play' && !state.watching && isActive(s), gun = play ? gunOf(world, s) : null, near = play && !gun ? mountable(world, s) : null;
  const up = $('useprompt'), pt = near ? say(WORDS.arm.mg.take) : play && DRV.on ? DRV.hang > 0.3 ? say(WORDS.car.slip) : DRV.t < 6 ? say(WORDS.car.keys[DRV.seat]) : '' : play && world.gorilla && gorillaUseWord(world, s) ? say(gorillaUseWord(world, s)) : play && world.seats && s.sits == null && seatNear(world, s) != null ? say(WORDS.sit) : play && world.car && s.sits == null && seatFor(world, s) ? say(WORDS.car.take[seatFor(world, s)]) : play && world.great && !(s.line && s.line2) && canLine(s) && vineNear(world, s) >= 0 ? say(WORDS.vine) : ''; if (up.dataset.t !== pt) { up.dataset.t = pt; up.innerHTML = pt; } up.hidden = !pt;
  const gh = $('gunhud'); gh.hidden = !gun;
  if (gun) { const st = gunState(gun), w = st.jam ? say(WORDS.arm.mg.jammed, st) : `${WORDS.arm.mg.heat} ${st.pct}%`, c = `${say(WORDS.arm.mg.fire)} · ${say(WORDS.arm.mg.leave)}`, wd = $('gunWord'), ctl = $('gunCtl');
    sty($('gunHeat'), 'width', `${st.pct}%`); gh.classList.toggle('hot', st.warn && !st.jam); gh.classList.toggle('jam', st.jam > 0); if (wd.textContent !== w) wd.textContent = w; if (ctl.dataset.t !== c) { ctl.dataset.t = c; ctl.innerHTML = c; } }
  const m = play && !gun ? gunMark(world, s) : null, mk = $('gunmark'); mk.hidden = !m;
  if (m) { mk.classList.toggle('taken', !m.free); mk.classList.toggle('near', !!near); placeMarker(mk, _gunAt.copy(m.gun.pos).addScaledVector(m.gun.up, MG.muzzle + 0.9), $('gundist'), WORDS.arm.mg.mark); }
}
// the weapons you carry, by their numbers, with the one in hand lit: only where there is more than one to switch between. A pad and a phone have no numbers: the strip shows what is in hand
function updateStrip(s) {
  const list = state.mode === 'play' && !state.watching && isActive(s) && !gunOf(world, s) ? weaponStrip(world, s) : [], el = $('wstrip'), f = form();
  // in a battle with mines, a chip after the weapons: the key that lays one and how many are left
  const mines = state.mode === 'play' && !state.watching && isActive(s) && world.minesOn && !s.zombie ? s.mines || 0 : -1;
  const sig = list.map(e => `${e.n}${KEY[SLOT_ACTIONS[e.n - 1]]}${e.has ? 1 : 0}${e.inHand ? 1 : 0}${e.count ?? ''}`).join('|') + f + `|m${mines}${KEY.lay}`;
  if (el.dataset.t !== sig) { el.dataset.t = sig; el.innerHTML = list.map(e => `<span class="w${e.inHand ? ' on' : ''}${e.has ? '' : ' gone'}" data-n="${e.n}">${f === 'key' && SLOT_ACTIONS[e.n - 1] ? `<kbd>${esc(keyName(KEY[SLOT_ACTIONS[e.n - 1]]))}</kbd>` : ''}${weaponIcon(e.weapon)}${e.count != null ? `<b>${e.count}</b>` : ''}</span>`).join('')
    + (mines >= 0 ? `<span class="w mine${mines ? '' : ' gone'}">${f === 'key' ? `<kbd>${esc(keyName(KEY.lay))}</kbd>` : ''}${esc(WORDS.arm.mines.label)}<b>${mines}</b></span>` : ''); }
  el.hidden = !list.length && mines < 0;
}
/* the weapons crate (cratepick.js). A chip under the crosshair while your arms are frozen, with the thaw counting down, and beside your crate for what it would give you; a marker on your crate while you carry nothing, until you are beside it;
   the action beside it gives back what you were issued (crate.js reclaim) */
const _crateAt = V3();
function updateCrateHud(s) {
  if (s.fr.arms) { if (P.armsAt == null) P.armsAt = world.time; } else P.armsAt = null; // (a mirror is not told when the arms froze: counted from when this client saw it)
  const play = state.mode === 'play' && !state.watching, st = play && isActive(s) ? armsState(world, s, P.armsAt) : null; P.atCrate = !!st && (st.kind === 'crate' || st.kind === 'rounds');
  { const t = st ? gs(say(WORDS.crate[st.kind], st)) : '', el = $('armschip');
    if (el.dataset.t !== t) { el.dataset.t = t; el.innerHTML = t; } el.hidden = !t; }
  { const mk = $('cratemark'), on = play && isActive(s) && !s.zombie && !P.atCrate && hasCrates(world) && !kitOf(s, world).length && !!crateAt(world, mySide(), _crateAt); mk.hidden = !on; if (on) placeMarker(mk, _crateAt, $('cratedist'), WORDS.crate.mark); }
}
// on a phone the suit panel is gone: what it said lives on the buttons it is about
// out of your body the same buttons are the ghost's: what is not his is hidden (style.css, body.ghost)
function ghostButtons() {
  const W = WORDS.hud.ghost.btn, back = !!PAST.B, b = GH.hold ? { s: world.soldiers[GH.hold.id] } : GH.power && !back ? ghostSees() : null, two = (id, t) => { const e = $(id); e.classList.remove('off', 'armed', 'roped'); e.hidden = !GH.power; txt(e.firstChild, t[0]); if (e.lastChild !== e.firstChild) txt(e.lastChild, t[1] || ''); };
  two('tFire', [GH.hold ? W.throw : W.take]); $('tFire').classList.toggle('off', !b); two('tPush', [W.enter]); two('tBlade', [b && !isActive(b.s) ? W.thaw : W.freeze]); $('tBlade').classList.toggle('off', !b);
  two('tTuck', [back || GH.time === 0 ? W.go : W.stop]); two('tLineL', back ? W.backFaster : GH.time === 0 ? W.back : W.slower); two('tLineR', back ? W.here : W.faster); txt($('tGrab'), W.fast); $('tGrab').classList.toggle('on', touchGrab);
}
function touchButtons(s) {
  MORE.sync(); lookTick(s); document.body.classList.toggle('tkall', GH.on || !!state.training || !!state.first); if (document.body.classList.contains('tkall')) MORE.close(); if (GH.on) { ghostButtons(); return; } for (const [id, t] of [['tFire'], ['tPush', 'Push'], ['tTuck', 'Tuck'], ['tGrab', 'Grab']]) { $(id).hidden = false; if (t) txt($(id), t); } txt($('tLineL').firstChild, 'Rope'); txt($('tLineR').firstChild, 'Rope');
  // the action: there only while there is something to use
  { const u = $('tUse'), on = !!gunOf(world, s), sits = s.sits != null, seat = !on && isActive(s) && (sits || seatNear(world, s) != null), ape = !on && isActive(s) && gorillaUseWord(world, s), can = !on && isActive(s) && (seat || !!ape || P.atCrate || !!mountable(world, s)), t = ape ? WORDS.gorilla.btn[ape === WORDS.gorilla.give ? 'give' : 'take'] : seat ? WORDS.sitBtn[sits ? 'up' : 'down'] : !on && P.atCrate ? WORDS.crate.touchBtn : WORDS.arm.mg.touchBtn[on ? 'leave' : 'take']; u.hidden = !(on || can); if (!u.hidden && (u.firstChild.textContent !== t[0] || u.lastChild.textContent !== t[1])) { u.firstChild.textContent = t[0]; u.lastChild.textContent = t[1]; } u.classList.toggle('armed', on); }
  const tb = $('tBlade'), armed = s.carry ? P.bladeHold != null && (performance.now() - P.bladeHold) / 1000 >= BLADE_HOLD : !!s.guard;
  const nx = swapTap(s), nxName = nx ? WORDS.arm.btn[nx] : ''; // what a tap of Blade swaps to, when a tap is the swap
  const ropes = ropeHands(s); // free hands: Fire is the right rope and the blade's button the left, as they lie under the thumb
  txt(tb.firstChild, ropes ? 'Rope' : s.zombie ? 'Claw' : s.carry ? 'Flag' : s.carry && armed ? 'Throw' : s.blade ? (armed ? 'Guard' : nx ? nxName : 'Sword') : nx ? nxName : 'Gone');
  txt(tb.lastChild, ropes ? 'left' : s.zombie ? 'tap: claw' : s.carry ? (nx ? `tap: ${nxName.toLowerCase()}` : 'hold: throw') : s.blade ? (armed ? 'is up' : s.hand === 'blade' ? 'hold: guard' : nx ? 'tap: swap' : 'tap: cut') : nx ? 'tap: swap' : 'thrown');
  tb.classList.toggle('armed', armed); tb.classList.toggle('roped', ropes); $('tFire').classList.toggle('roped', ropes); tb.classList.toggle('off', !ropes && (s.fr.arms || !s.blade && !s.zombie && !s.carry && !nx));
  tb.hidden = !ropes && !s.zombie && !s.carry && !carries(world, 'blade', s); // a battle with no blades has no blade button
  $('tThrow').hidden = !(isActive(s) && s.blade && s.hand === 'blade' && !s.zombie && !s.carry);
  { const b = $('tNade'), n = carries(world, 'grenade', s) ? s.grenades || 0 : -1; b.hidden = n < 0 || !isActive(s) || !!s.zombie; if (!b.hidden) { const t = `${n}`; if (b.lastChild.textContent !== t) b.lastChild.textContent = t; b.classList.toggle('off', !n || s.fr.arms); } } // the grenade's own button: there while the loadout carries grenades, with how many are left
  { const sc = $('tScope'); sc.hidden = !(isActive(s) && canScope(s)); sc.classList.toggle('armed', !!P.scope); }
  txt($('tFire'), ropes ? 'Rope' : s.zombie ? 'Claw' : isActive(s) && s.stowed ? 'Draw' : isActive(s) && s.hand === 'blade' ? 'Cut' : isActive(s) && s.hand === 'grenade' ? say(WORDS.arm.throwBtn, { n: s.grenades || 0 }) : 'Fire'); $('tFire').classList.toggle('off', isActive(s) && !s.zombie && !ropes && !s.stowed && (!s.hand || (s.carry && s.hand === 'blade')));
  { const b = $('tKick'); b.hidden = !!s.zombie || !isActive(s); b.classList.toggle('off', !!s.fr.legs); }
  { const b = $('tStow'); b.hidden = !!s.zombie; txt(b.firstChild, s.stowed ? 'Draw' : 'Hands'); const free = handsFree(s); txt(b.lastChild, s.stowed ? 'hands free' : free ? 'free' : 'free both'); b.classList.toggle('free', free); b.classList.toggle('off', !s.stowed && (!s.hand || !!s.carry || s.fr.arms)); } // a carrier cannot cut: both hands on the flag
  const can = canLine(s); for (const [id, side, name] of [['tLineL', -1, 'L'], ['tLineR', 1, 'R']]) { const b = $(id); b.hidden = world.lines === false; txt(b.lastChild, `${name} · ${world.lines === 'endless' ? WORDS.hud.endless : s.lines}`); b.classList.toggle('off', !can && !ropeOn(s, side)); }
  $('tPush').classList.toggle('off', s.fr.legs ? !canLetGo(s) : kneesUp(s)); $('tGrab').classList.toggle('on', touchGrab || !!s.hold || !!(s.grab && s.contact));
}
function updateArenaHud(s, dt) {
  const w = world, side = mySide(), def = currentDef(), sv = w.sv;
  if (sv) {
    txt($('clock'), sv.phase === 'break' ? `0:${String(Math.max(0, Math.ceil(sv.next - w.time))).padStart(2, '0')}` : fmtTime(w.time));
    txt($('cOurs'), sv.wave); txt($('cOursName'), 'Wave'); txt($('cEnemy'), sv.phase === 'break' ? 0 : sv.left ?? 0); txt($('cEnemyName'), 'Drift');
  } else {
    txt($('clock'), !(w.def.timeLimit < Infinity) ? fmtTime(w.time) : fmtTime(Math.max(0, def.timeLimit - w.time + (w.stopT || 0)))); // no time limit: the clock counts up
    txt($('cOurs'), w.score[side]); txt($('cEnemy'), w.score[1 - side]);
  }
  objTick -= dt; if (objTick <= 0) { objTick = 0.25; setObjective(...arenaObjective()); }
  // Dead Orbit: beside a frozen teammate, say how to thaw them
  if (sv && side === 0 && isActive(s)) {
    let mate = null; for (const m of ourArmy().soldiers) if (m !== s && m.outT != null && m.pos.distanceTo(s.pos) < REVIVE_REACH + 1.5) { mate = m; break; }
    if (mate) showPrompt(say(WORDS.hud.thaw.t, { who: label(mate) }), say(WORDS.hud.thaw.s, { pct: Math.round(clamp(mate.reviveT / REVIVE_TIME, 0, 1) * 100) })); else showPrompt(null);
  }
}
// arena markers: in capture the flag, both flags; in Dead Orbit, the nearest Drifter (survivors) or survivor (the Drift)
function arenaMarkers(s) {
  const gm = $('gatemark'), em = $('enemymark'), side = mySide();
  if (world.flags && flagsOn(world)) {
    $('gamemark').hidden = true; em.classList.remove('game');
    const theirs = world.flags[1 - side], mine = world.flags[side];
    gm.hidden = theirs.carrier === s; if (!gm.hidden) placeMarker(gm, theirs.carrier ? theirs.carrier.pos : theirs.pos, gd, theirs.state === 'carried' ? 'Escort' : 'Flag');
    if (s.carry) { gm.hidden = false; placeMarker(gm, mine.home, gd, mine.state === 'home' ? 'Home' : 'Home (flag gone)'); }
    em.hidden = mine.state === 'home'; if (!em.hidden) placeMarker(em, mine.carrier ? mine.carrier.pos : mine.pos, $('enemydist'), mine.carrier ? 'Thief' : 'Our flag');
    return;
  }
  const games = world.games ? gamesAt(world, s).filter(g => g.id !== pinged()) : []; gm.hidden = !games.length; if (games[0]) placeMarker(gm, games[0].pos, gd, games[0].name); // (a game waits on each of these roofs: gameplay.js)
  if (world.games) { em.classList.toggle('game', true); em.hidden = games.length < 2; if (games[1]) placeMarker(em, games[1].pos, $('enemydist'), games[1].name); const third = $('gamemark'); third.hidden = games.length < 3; if (games[2]) placeMarker(third, games[2].pos, $('gamedist'), games[2].name); return; }
  em.classList.remove('game');
  if (world.sv) {
    let best = null, bd = Infinity; for (const m of world.soldiers) if (m.army.side !== side && isActive(m) && !m.dormant) { const d = m.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = m; } }
    em.hidden = !best || bd < 15 * 15; if (!em.hidden) placeMarker(em, best.pos, $('enemydist'), side === 0 ? 'Drift' : 'Prey');
  } else em.hidden = true;
}

/* ================= camera ================= */
/* in a grip the view turns with the pair: held by another suit, always, so the one holding stays where he was on the screen; holding, while your move keys climb you round
   the other suit, so he stays in front of you as the pair turns (the rest of the time the pair follows your look, and a view that turned with it would chase itself).
   The turn is read off the held suit's tumble (tq), which the sim and a mirror both turn with the pair, frame to frame, in either seat; the Motion setting down takes its roll out */
const HELD_VIEW = { by: -1, was: new THREE.Quaternion() }, _heldQ = new THREE.Quaternion(), _heldF = V3(); let heldMove = 0, heldAhead = 0;
function heldView(s) {
  const live = !s.full && state.mode === 'play' && !state.watching, o = live ? s.heldBy || s.hold : null, b = o && s.hold ? o : s, by = o ? (s.hold ? 1e4 : 0) + o.id : -1;
  if (by < 0 || by !== HELD_VIEW.by) { HELD_VIEW.by = by; HELD_VIEW.was.copy(b.tq); return; }
  turnSince(_heldQ, b.tq, HELD_VIEW.was); HELD_VIEW.was.copy(b.tq); if (_heldQ.w > 1 - 1e-12) return;
  if (s.hold && (o.full || o.orb || heldMove < 0.05)) return; // (the sim climbs round only a live suit, on a move of 0.05 or more: world.js)
  if (world.gravity) { _heldQ.x = _heldQ.z = 0; if (Math.abs(_heldQ.y) + Math.abs(_heldQ.w) < 1e-6) return; _heldQ.normalize(); } // (where there is a down, a grip turns his view and never tips it: nothing there brings it back level)
  else if (!SET.motion) withoutRoll(_heldQ, _heldQ, lookForward(_heldF));
  P.bodyQ.premultiply(_heldQ);
}
/* in a grip, held or holding, the view steps back behind your eye (heldview.js GRIP_VIEW) and comes back to it once the grip is over and the other suit is clear: at
   contact range the other suit's chest was all the eye could see. Where it steps to depends on where he is (gripOffset): straight back for one in front, over your shoulder
   for one beside or behind you, past him. It still looks down your aim, at the other suit's distance along it, so the crosshair is on the line the cut follows. Your own suit
   is not drawn, as ever, and your hands stay in front of the view. GRIP_CAM.eye: the eye itself, which the aiming aids read (updateAim); with: the suit of the last grip;
   off: where the view steps to, eased so a look round moves it smoothly */
const GRIP_CAM = { k: 0, ahead: 1.5, eye: V3(), with: null, off: { right: 0, up: GRIP_VIEW.up, back: GRIP_VIEW.back } }, _gco = { right: 0, up: 0, back: 0 }, _gcv = V3(), _gcw = V3(), _gcq = new THREE.Quaternion();
function gripView(s, dt) {
  GRIP_CAM.eye.copy(camera.position); FP_OFF.set(0, 0, 0); if (TP.on) { GRIP_CAM.k = 0; GRIP_CAM.with = null; return; } // (from behind you see him already)
  const live = !s.full && state.mode === 'play' && !state.watching, g = live ? s.heldBy : null; /* (the one you hold you see from your own eyes: the view sliding back a metre as the hand closed was felt as lag) */ if (g) GRIP_CAM.with = g; else if (!live) GRIP_CAM.with = null;
  const w = GRIP_CAM.with, o = g || (w && w.pos.distanceTo(s.pos) < GRIP_VIEW.clear ? w : null); if (!o) GRIP_CAM.with = null;
  aimForward(_gcw); const was = GRIP_CAM.k; GRIP_CAM.k = gripEase(was, !!o, dt, !!SET.motion); if (GRIP_CAM.k < 0.002) { GRIP_CAM.k = 0; return; }
  if (o) {
    const at = o.rpos || o.pos; _gcv.subVectors(at, camera.position).applyQuaternion(_gcq.copy(camera.quaternion).invert()); gripOffset(_gco, _gcv.x, _gcv.y, -_gcv.z);
    const f = GRIP_CAM.off, r = was < 0.002 ? 1 : Math.min(1, dt * 4); f.right += (_gco.right - f.right) * r; f.up += (_gco.up - f.up) * r; f.back += (_gco.back - f.back) * r;
    GRIP_CAM.ahead += (clamp(_gcv.subVectors(at, camera.position).dot(_gcw), GRIP_VIEW.near, GRIP_VIEW.far) - GRIP_CAM.ahead) * Math.min(1, dt * 4);
  }
  // out to the side sooner than back, so a view stepping past a suit behind you goes round him rather than through him
  const k = GRIP_CAM.k, e = k * k * (3 - 2 * k), f = GRIP_CAM.off; _gcv.set(f.right * Math.min(1, 2 * e), f.up * e, f.back * e).applyQuaternion(camera.quaternion); const want = _gcv.length(); _gcv.divideScalar(want);
  camera.position.addScaledVector(_gcv, clearAlong(camera.position, _gcv, want, world.stars, world.great ? roomEnds(camera.position) : [HX, HY, H], world.round ? SPHERE_R : 0));
  FP_OFF.subVectors(camera.position, GRIP_CAM.eye);
  _gcv.copy(GRIP_CAM.eye).addScaledVector(_gcw, GRIP_CAM.ahead).sub(camera.position).normalize(); camera.quaternion.premultiply(_gcq.setFromUnitVectors(_gcw, _gcv));
}
/* third person (Settings > Display, or its key): the camera on an arm over your right shoulder. All it does is worked out in thirdcam.js; here it is given the eye, the look and the rules' own distance to the nearest surface. The
   crosshair stays in the middle: what is under it is what the aim is turned to (thirdTurn), from the eye, where the rules begin a shot, a cut, a rope and a throw. Your own eyes for a scope and the machine gun, and where there is no room */
const TP = { on: false, eye: V3(), at: V3(), T: newThird(), was: { x: 0, y: 0, z: 0 }, k: 0, aim: 0, scope: 0, d: 60, hub: 0, rails: null }, _tp = V3(), _tq = V3(), _tr = V3(), _tn = V3(), TAX = { r: V3(), u: V3(), b: V3() }, _tk = { right: 0, up: 0 };
const thirdOn = () => LT.on ? LT.third : !!SET.third;
const AIM_MARKS = ['cross', 'bolt', 'strikecue', 'handcue', 'guardcue', 'charge', 'target', 'eta', 'hitlabel']; // everything that stands at the aim: it goes with the middle of the picture (liveFrame)
const thirdWant = s => thirdOn() && s.mount == null;
const thirdMay = s => !!s && !GH.on && !(P.scopeK > SCOPE.ring) && ((thirdWant(s) && !TP.T.tight) || TP.T.k > 0);
const thirdGap = p => { const d = nearestSurface(_tr.set(p.x, p.y, p.z), _tn, 0).d; return TP.rails ? Math.min(d, railGap(p, H, TP.rails)) : d; };
// f: the look, a unit vector, turned into the aim: from the eye to what is under the crosshair. The one you hold is not aimed at: he swings round to your aim, and would chase it for ever
function thirdTurn(f) {
  const s = mySoldier(); if (!s) return f; const o = TP.T.off; _tp.set(o.x, o.y, 0).applyQuaternion(aimQ); const c = probe(world, eyeOf(s, _tq).add(_tp), f, myPilot);
  TP.d = depthOf(c.t, !!c.hit && c.hit !== s.hold && c.hit !== s.heldBy); return f.multiplyScalar(TP.d).add(_tp).normalize();
}
const thirdAxes = () => { TAX.r.set(1, 0, 0).applyQuaternion(camera.quaternion); TAX.u.set(0, 1, 0).applyQuaternion(camera.quaternion); TAX.b.set(0, 0, 1).applyQuaternion(camera.quaternion); return TAX; };
function thirdView(dt) {
  const s = mySoldier(), T = TP.T; if (!thirdOn() && T.k <= 0) { T.fresh = true; T.tight = false; return; }
  bind(world); if (TP.hub !== (world.round ? HUB_R : 0)) { TP.hub = world.round ? HUB_R : 0; TP.rails = TP.hub ? railsOf(HUB_R, GATE_R) : null; } TP.eye.copy(s.rpos || s.pos).addScaledVector(_tp.set(0, 1, 0).applyQuaternion(P.bodyQ), EYE - CROUCH.eye * P.crouchK - (PRONE.eye - CROUCH.eye) * (P.proneK || 0)); if (TP.eye.distanceToSquared(TP.at) > 9) T.fresh = true; TP.at.copy(TP.eye); // (another place in one frame, a body taken over or a new start: the arm begins there, not on its way from the last)
  // on a server your body is drawn a moment ahead of the last word on it, and at speed that can be some way into a wall: the arm begins in the room all the same, where the rules would have your eye
  for (let i = 0; i < 3; i++) { const d = nearestSurface(TP.eye, _tn, 0).d; if (d > R - EYE - 0.02) break; TP.eye.addScaledVector(_tn, R - EYE - d); }
  const narrow = narrowOf(camera.fov, camera.aspect), aim = P.aimK || 0, scope = P.scopeK / SCOPE.ring;
  stepThird(T, dt, TP.eye, thirdAxes(), s.vel, thirdGap, thirdWant(s), narrow, mainHand(s));
  // out of your eyes, back into them, and in for the sights: the look turns by the little it takes to keep the crosshair on what it was on
  if ((TP.k !== T.k || TP.aim !== aim || TP.scope !== scope) && state.mode === 'play' && !UP.S.on) { const k = T.k; T.k = TP.k; Object.assign(TP.was, thirdOff(T, TP.aim, TP.scope, narrow)); T.k = k; keepOn(_tk, TP.was, thirdOff(T, aim, scope, narrow), Math.max(TP.d, 5));
    const yaw = -_tk.right / Math.max(0.3, Math.cos(P.pitch)); camera.quaternion.premultiply(_gcq.setFromAxisAngle(_tp, yaw)).multiply(_q.setFromAxisAngle(X_AXIS, _tk.up)); P.bodyQ.multiply(_q.setFromAxisAngle(Y_AXIS, yaw)); P.pitch = clamp(P.pitch + _tk.up, -1.9, 1.45); thirdAxes(); }
  TP.k = T.k; TP.aim = aim; TP.scope = scope; thirdOff(T, aim, scope, narrow); if (!TP.on) return;
  // while they have him the camera stands further off: the three round him are the picture, and the one behind him was in the lens
  { const C = isHeld(world, myPilot) ? world.chase : null; STARE.far += ((C && C.phase === 'caught' && C.stage !== 'thrown' ? C.in ? 0.25 : C.stage === 'slam' || C.stage === 'pin' ? 0.35 : 1 : 0) - STARE.far) * Math.min(1, dt * 3); if (STARE.far > 0.01) { T.off.x *= 1 - 0.2 * STARE.far; T.off.y *= 1 + 0.7 * STARE.far; T.off.z *= 1 + 0.75 * STARE.far; } }
  _tq.copy(camera.position).lerp(TP.eye, thirdEase(T.k)); for (let i = 0; i < 6; i++) { thirdPlace(camera.position, _tq, TAX, T.off); if (thirdGap(camera.position) > 0.1) break; T.off.x *= 0.7; T.off.y *= 0.7; T.off.z *= 0.7; } // (the last word: never inside anything)
  s.eyeing = Math.max(aim, Math.min(1, scope)); NEAR.value.set(-T.off.x, -T.off.y, -T.off.z, 1 + Math.max(1 - thirdEase(T.k), Math.min(1, -Math.min(0, T.s)))); knees.forEach((k, i) => { k.visible = false; kneeShins[i].visible = false; });
}
// a shot that something nearer than the crosshair would stop (a wall's edge, a body beside you) says so: a small cross on the place it would really end
function thirdCross(s, c) {
  const el = $('blocked'); let on = TP.on && (s.hand === 'gun' || s.hand === 'm24' || s.hand === 'pistol' || s.hand === 'shotgun') && !s.fr.arms && !s.full && c.t < 90;
  if (on) { camera.updateMatrixWorld(); _tp.copy(_aim).multiplyScalar(c.t).add(_eye).sub(s.pos).add(s.rpos || s.pos).applyMatrix4(_m4.copy(camera.matrixWorld).invert()); on = strays(_tp); }
  if (el.hidden === on) el.hidden = !on; if (on) { const k = innerHeight / 2 * camera.projectionMatrix.elements[5] / -_tp.z; el.style.translate = `${(_tp.x * k).toFixed(1)}px ${(-_tp.y * k).toFixed(1)}px`; }
}
function thirdSwitch() { if (LT.on && LT.dock) { SET.third = thirdOn() ? 0 : 1; LT.third = !!SET.third; saveSettings(); syncSettingsUI(); liveBar(); Audio.click(); return; } if (LT.on) { LT.third = !thirdOn(); liveBar(); Audio.click(); return; } SET.third = SET.third ? 0 : 1; saveSettings(); syncSettingsUI(); Audio.click(); }
/* the steps of legs with weight in his own eyes (weightgait.js), and heard: the eye goes up and down with each foot and rolls a hint, goes down a little as he lands, and the view is wider in a sprint. Nothing here turns or tips the view, and the aim is not read from it.
   Motion off (Settings, or the system's own wish) leaves the sounds and nothing else */
const _legEye = { y: 0, roll: 0 };
function legsView(s, dt) {
  const G = s.anim && s.anim.ground, W = runsHere() && G && G.W || null, mo = !!SET.motion && !REDUCED.matches && state.mode === 'play' && !state.paused, foot = !!s.contact && s.contact.n.y >= GRAV.footing;
  if (foot && P.fell > 0) { P.landV = P.fell; P.landT = 0; } else P.landT = (P.landT ?? 9) + dt; P.fell = foot || s.line || s.line2 ? 0 : -s.vel.y;
  weightEye(mo ? W : null, _legEye); const k = Math.min(1, dt * 28); P.eyeY += (_legEye.y - P.eyeY) * k; P.eyeRoll += (_legEye.roll - P.eyeRoll) * k; if (Math.abs(P.eyeY) < 1e-5) P.eyeY = 0; if (Math.abs(P.eyeRoll) < 1e-6) P.eyeRoll = 0;
  FX.run += ((mo && W ? weightWide(W) : 0) - FX.run) * Math.min(1, dt * 6); if (FX.run < 1e-3) FX.run = 0;
  camera.position.y += P.eyeY - (mo && !(s.roll && !s.roll.own) ? landingDip(P.landV, P.landT) : 0);
}
// each foot as it comes down, and a hard stop: heavier the faster he goes
function footSounds() {
  if (!runsHere()) return; const mine = mySoldier();
  for (const s of world.soldiers) { const G = s.anim && s.anim.ground, L = G && G.W && G.W.steps; if (!L || !L.length) continue;
    for (const e of L.splice(0)) { const own = s === mine; if (e.k === 'step') { sfx(Audio.thud, s.pos, (0.06 + 0.42 * e.hard) * (own ? 1 : 0.7)); if (own) Audio.crawlTick(0.5 + 1.3 * e.hard); } else if (own) for (const [ms, v] of [[0, 2.6], [45, 2], [95, 1.3], [150, 0.7]]) setTimeout(() => Audio.crawlTick(v * e.hard), ms); else sfx(Audio.bump, s.pos, 0.2 * e.hard); } }
}
// held on the floor by the police his face is turned to the one before him (chaseplay.js stareAt): the view goes there as fast as a head is wrenched round, by the look every hand uses
const _stQ = new THREE.Quaternion(), _stV = new THREE.Vector3();
const STARE = { k: 0, at: new THREE.Vector3(), lookT: 0, far: 0 }, LED = ['march', 'out', 'walk', 'open'];
function stareView(dt) {
  const play = state.mode === 'play' && !state.paused, C = isHeld(world, myPilot) ? world.chase : null, up = play && C && C.phase === 'caught' && (C.stage === 'haul' || LED.includes(C.stage) && performance.now() - STARE.lookT > 900) && C.dir || play && C && C.phase === 'jail' && C.out === 'drag' && performance.now() - STARE.lookT > 900 && C.dir, eye = play ? stareAt(world) : null, own = STARE.lookT; STARE.k += ((eye && C.stage === 'pin' ? 1 : 0) - STARE.k) * Math.min(1, dt * 4); if (eye) STARE.at.copy(eye); if (!eye && !up) return;
  // (dragged to his feet, he is turned the way they go; walked, softly, and only while he does not look about himself: he sees the station, the gate and the cell he is brought to)
  if (eye && TP.on) { const m = mySoldier().pos; _stV.set(eye.x - m.x, 0, eye.z - m.z).normalize().y = -0.2; } /* (from behind: along the floor to the one over him, or the camera, which is above that face, would look down on their heads) */ else if (eye) _stV.copy(eye).sub(camera.getWorldPosition(_v)); else _stV.set(C.dir.x, -0.05, C.dir.z); _stV.applyQuaternion(camera.getWorldQuaternion(_stQ).invert()); const f = Math.min(1, dt * (eye || C.stage === 'haul' ? 9 : 2.6)), k = LOOK_RAD * SET.sens * scopeLook(P.scopeK, P.aimK, P.aimZ), yaw = Math.atan2(_stV.x, -_stV.z), pitch = Math.atan2(_stV.y, Math.hypot(_stV.x, _stV.z)); look(yaw * f / k, (SET.invert ? 1 : -1) * pitch * f / k); STARE.lookT = own;
}
// in their car the view turns with it, as in any car: put in, he is set down looking over its nose, and from then on he looks where he likes
function rideView(dt) {
  driveFrame(world, mySoldier(), state.paused ? 0 : dt, thirdOn()); if (DRV.on) return; // (the car you drive yourself: driveplay.js. It never turns the view)
  const D = rideFrame(world, state.paused ? 0 : dt, thirdOn()); if (!D.on) return; P.bodyQ.multiply(_q.setFromAxisAngle(Y_AXIS, D.turn)); if (D.in > 0.9) return;
  noseAt(_stV).applyQuaternion(_stQ.copy(P.bodyQ).invert()); P.bodyQ.multiply(_q.setFromAxisAngle(Y_AXIS, -Math.atan2(_stV.x, -_stV.z) * Math.min(1, dt * 8))); P.pitch += (-0.04 - P.pitch) * Math.min(1, dt * 8);
}
// where the camera is on the ride: his eye in the back seat, or behind the car, no nearer a wall than any third person camera
function rideCamera() {
  if (!RIDE.on && !DRV.on) return; if (DRV.on ? DRV.eyes : RIDE.eyes) { if (DRV.seat === 'top') return; if (DRV.on) driverEye(camera.position); else seatAt(camera.position); return; } NEAR.value.w = 0; thirdAxes(); _tq.copy(DRV.on ? DRV.at : RIDE.at); _tq.y += 1.3;
  for (let k = 1; k > 0.2; k *= 0.8) { camera.position.copy(_tq).addScaledVector(TAX.b, 9.5 * k).addScaledVector(TAX.u, 1.9 * k); if (thirdGap(camera.position) > 0.2) break; }
}
const _al = V3(), _ae2 = V3(), _aq = new THREE.Quaternion();
function stepPlayerAimAssist(s, dt) {
  if (state.mode !== 'play' || state.paused || state.watching || GH.on || !s || !isActive(s) || !world) { P.manualLook = 0; P.assist = newAimAssistState(); return; }
  const moved = P.manualLook > 1.5 || Math.hypot(pad.rx, pad.ry) > 0.02; P.manualLook = 0;
  const cfg = state.online ? (world.aimAssist ? aimAssistConfig(world.aimAssist.reach, world.aimAssist.hold) : null) : aimAssistConfig(SET.aimReach, SET.aimHold);
  eyeOf(s, _ae2); lookForward(_aa);
  if (!cfg || !cfg.on) { stepAimAssist(P.assist, { w: world, s, eye: _ae2, losEye: _ae2, aim: _aa, inSight: false, moved, dt, cfg: null }, _at); return; }
  if (TP.on) { const o = TP.T.off; _tp.set(o.x, o.y, 0).applyQuaternion(aimQ); _ae.copy(_ae2).add(_tp); } else _ae.copy(_ae2);
  const inSight = (P.aimAt != null && canAim(s) && !armUp()) || (!!P.scope && canScope(s));
  if (stepAimAssist(P.assist, { w: world, s, eye: _ae, losEye: _ae2, aim: _aa, inSight, moved, dt, cfg }, _at)) {
    _al.copy(_at).applyQuaternion(_aq.copy(P.bodyQ).invert());
    const horiz = Math.hypot(_al.x, _al.z);
    if (horiz > 0.05) P.bodyQ.multiply(_aq.setFromAxisAngle(Y_AXIS, Math.atan2(-_al.x, -_al.z)));
    P.pitch = clamp(Math.atan2(_al.y, horiz), -1.9, 1.45);
    if (TP.on && P.assist.id >= 0) { const lm = world.soldiers[P.assist.id]; if (lm) TP.d = Math.max(0.7, lm.pos.distanceTo(_ae2)); }
  }
}
function updateCamera(dt) { if (P.sit) turnSeat(dt);
  const s = mySoldier(); if (!s) return;
  heldView(s); rideView(dt); stareView(dt);
  turnView(s, dt);
  if (VW.on || VW.busy) P.pitch = viewStep(VW, { q: P.bodyQ, pitch: P.pitch, n: isActive(s) && wallHeld(s) && !s.hold && !onFeetAtWall(s) ? s.contact.n : null, floor: !!s.contact && (s.contact.n.y >= GRAV.footing || onFeetAtWall(s)), dt }); if (VW.on && !isActive(s)) VW.on = false;
  const up = _v.set(0, 1, 0).applyQuaternion(P.bodyQ);
  P.crouchK = (P.crouchK || 0) + ((s.crouched ? 1 : 0) - (P.crouchK || 0)) * Math.min(1, dt * 14); // the eye goes down with a crouch and comes back
  P.slideK = (P.slideK || 0) + ((s.slide ? 1 : 0) - (P.slideK || 0)) * Math.min(1, dt * 14); // crouch-slide dips slightly lower and tilts gently
  P.proneK = (P.proneK || 0) + ((s.prone ? 1 : s.clings ? 0.45 : 0) - (P.proneK || 0)) * Math.min(1, dt * 9); // lying flat: the eye on the floor, eased
  camera.position.copy(s.rpos || s.pos).addScaledVector(up, EYE - CROUCH.eye * P.crouchK - (SLIDE.eye - CROUCH.eye) * (P.slideK || 0) - (PRONE.eye - CROUCH.eye) * (P.proneK || 0)); if (STARE.k > 0.01) camera.position.lerp(STARE.at, 0.5 * STARE.k); // (pulled up by the collar, face to face)
  if (FX.knock > 0) { FX.knock = Math.max(0, FX.knock - dt * 5); if (SET.motion) camera.position.addScaledVector(up, -0.3 * FX.knock); }
  // the fold you feel on landing: the view dips toward the surface and comes back
  P.dip += ((s.absorb && !(runsHere() && s.absorb.n.y >= GRAV.footing) ? 0.32 : 0) - P.dip) * Math.min(1, dt * 12); if (P.dip > 0.005 && SET.motion && (world.gravity || s.contact)) camera.position.addScaledVector(world.gravity ? Y_AXIS : s.contact.n, -P.dip); // (where there is gravity the knees bend down, whatever he touches: a wall and a floor that take turns as the surface must not throw the eye between them)
  if (runsHere() || P.eyeY || P.eyeRoll || FX.run) legsView(s, dt);
  // the landing roll in your own eyes: nothing turns. The eye goes down toward the ground and comes back (less what a crouch already took), and the hands come in
  { const rp = rollNow(world, s), rl = rollLeft(world, s); P.rollK = rp >= 0 ? rollTuck(rp) * rl : 0; if (rp >= 0 && !(s.roll && s.roll.own && runsHere())) camera.position.addScaledVector(world.gravity ? Y_AXIS : up, -Math.max(0, rollEye(rp) * rl - CROUCH.eye * P.crouchK)); } /* (a roll that came by itself out of a run takes no more of his eye than a landing does: legsView) */
  stepPlayerAimAssist(s, dt);
  camera.quaternion.copy(P.bodyQ).multiply(_q.setFromAxisAngle(X_AXIS, P.pitch)); if (P.eyeRoll) camera.quaternion.multiply(_q.setFromAxisAngle(Z_AXIS, P.eyeRoll)); if (SET.motion && P.slideK > 0.005) camera.quaternion.multiply(_q.setFromAxisAngle(Z_AXIS, -0.075 * P.slideK));
  FP_EYE.copy(camera.position).sub(s.rpos || s.pos).addScaledVector(up, -EYE); // (your own body is kept under it: render.js)
  gripView(s, dt);
  // speed under gravity: the view widens, thin lines stream past and the wind rises; a rope that starts to pull jolts the view. The motion setting off keeps only the wind
  const fast = gravOn() && state.mode === 'play' && !state.paused, feel = speedFeel(fast ? s.vel.length() : 0, !!SET.motion);
  FX.speed += (feel.fov - FX.speed) * Math.min(1, dt * 3); speedFx(s.vel, feel.lines); FX.wind = feel.wind; FX.pull = fast && s.pulling ? 1 : 0;
  if (FX.pull && !FX.pulled && SET.motion) FX.shake = Math.max(FX.shake, 0.3); FX.pulled = !!FX.pull;
  // the scope: in while its button is held (or a phone's is on) and the M24 is in a hand that works; anything else takes the eye off it
  { const want = !!P.scope && canScope(s) && state.mode === 'play' && !state.paused; if (P.scope && !want && state.mode === 'play' && !state.paused) P.scope = false; P.scopeK = scopeEase(P.scopeK, want, dt); const ring = P.scopeK > SCOPE.ring, el = $('scope'); if (el.hidden === ring) { el.hidden = !ring; Audio.scopeIn(ring); } }
  P.aimK = scopeEase(P.aimK || 0, P.aimAt != null && canAim(s) && !armUp() && state.mode === 'play' && !state.paused, dt, SCOPE.aimEase);  P.aimZ = sightZoom(s.hand);// the rifle's sights, the same way (the watch raised lowers them: the gun at your eye went through the arm it is on)
  if (SET.motion) {
    FX.fovKick = Math.max(0, FX.fovKick - dt * 2.2); FX.shake = Math.max(0, FX.shake - dt * 2.5);
    const sh = FX.shake * FX.shake * 0.02; if (sh > 0) { FX.shakeSeed += dt * 40; camera.quaternion.multiply(_q.setFromAxisAngle(X_AXIS, Math.sin(FX.shakeSeed * 1.3) * sh)).multiply(_q.setFromAxisAngle(Y_AXIS, Math.cos(FX.shakeSeed * 1.7) * sh)); }
    const more = FX.fovKick * 7 + FX.speed + FX.run - (coils(s) ? chargeLevel() * 4 : 0), W = P.wide || (P.wide = { x: 0, v: 0 }); if (runsHere() && state.mode === 'play') stepWide(W, more, dt); else { W.x = more; W.v = 0; } const fov = scopeFov(fitFov() + W.x, P.scopeK, P.aimK, P.aimZ); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  } else { FX.fovKick = 0; FX.shake = 0; const fov = scopeFov(fitFov(), P.scopeK, P.aimK, P.aimZ); if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); } }
  viewWeight(s, dt); breathView(s, dt);
  // the frozen-leg shield: the knees come up either side of the crosshair and just under it, and the gun comes in between them and nearer than they are
  const shield = shielding(s, P.tucked), kk = Math.min(1, dt * 10); FX.shield = (FX.shield || 0) + ((shield ? 1 : 0) - (FX.shield || 0)) * kk; const shv = FX.shield < 1e-3 ? 0 : FX.shield;
  knees.forEach((k, i) => { k.visible = s.mount == null && shv > 0.05; const ty = shield ? SHIELD.fp.knee.y : P.tucked || coils(s) ? -0.44 : -0.8; k.position.y += (ty - k.position.y) * kk; k.position.x = (i ? 1 : -1) * (0.17 + (SHIELD.fp.knee.x - 0.17) * shv); kneeShins[i].visible = shv > 0.5; });
  kneeMat.color.copy(s.fr.legs ? FROZEN_COLOR : suitColor(s.army));
  handsView(s, dt, shv); thirdView(dt); rideCamera();
}
// sitting down he comes round to face the way the seat does, and his view with him (seatpose.js); from there on it is his own again
function sitView(s) { _v.set(0, 0, -1).applyQuaternion(P.bodyQ); P.sit = { t: SEATED.glide, turn: yawTo(Math.atan2(_v.x, _v.z), Math.atan2(s.fwd.x, s.fwd.z)) }; if (!SET.motion || REDUCED.matches) turnSeat(SEATED.glide); }
function turnSeat(dt) { const V = P.sit; if (!V) return; const a = seatTurn(V, dt); P.bodyQ.multiply(_q.setFromAxisAngle(Y_AXIS, a)); P.pitch += (SEATED.level - P.pitch) * Math.min(1, dt * 9); if (!(V.t > 0)) P.sit = null; }
/* your own hands and what is in them, from your soldier as the rules have it. The intro draws them too (introCamera): before this they were left as the page had last drawn them
   until play began, so every intro showed the flash gun in hand, whatever you carried */
// the draw (drawin.js): it begins DRAW.dur before the intro ends, so the weapon is up as control begins, or as play begins when there was no intro to see
function drawNow() {
  if (P.drawT != null) return; P.drawT = 0; const s = mySoldier(); if (!SET.motion || !s || s.zombie || !s.hand || s.full) return;
  Audio.swap(s.hand, 0.85);
}
// what the weapon in your hand feels (weaponmove.js): the push on your body in the view's frame, and how fast you fly
const HM = { pv: V3(), a: V3(), q: new THREE.Quaternion(), id: -1, o: { acc: [0, 0, 0], speed: 0, steady: false, now: 0 } };
function handMove(s, dt) {
  if (HM.id !== s.id) { HM.id = s.id; HM.pv.copy(s.vel); HM.a.set(0, 0, 0); }
  if (dt > 0) { const a = _sw.subVectors(s.vel, HM.pv).divideScalar(Math.max(dt, 1 / 240)); if (a.lengthSq() > 3600) a.setLength(60); HM.a.lerp(a, 1 - Math.exp(-dt * 18)); HM.pv.copy(s.vel); }
  _sw.copy(HM.a).applyQuaternion(HM.q.copy(camera.quaternion).invert()); const o = HM.o; o.acc[0] = _sw.x; o.acc[1] = _sw.y; o.acc[2] = _sw.z; o.speed = s.vel.length(); o.steady = P.scopeK > 0.05 || P.aimK > 0.05 || !!s.hold || !!s.rlK; o.now = performance.now() / 1000; return o;
}
// how he runs, for his own hands (runhands.js): the stride's phase is the one the bob goes by. drive: how much of a sprint it is
const RUNL = { phase: 0, run: 0, drive: 0 }, onSoles = s => gravOn() && !!s.contact && s.contact.n.y >= GRAV.footing;
function runLook(s) {
  const G = s.anim && s.anim.ground, W = runsHere() && G && G.W || null; RUNL.phase = CAM.phase / (2 * Math.PI); RUNL.run = !gravOn() || !SET.motion ? 0 : CAM.bob.x * clamp(s.vel.length() / 7, 0, 1) * (1 - 0.6 * (P.crouchK || 0)); RUNL.drive = W ? W.drive : 0; return RUNL; }
// his breath, where a sprint costs some (sim/run.js, breathe): a thin bar while any of it is gone, and he is heard breathing, harder the less there is
let windEl = null, windT = 0;
function breathView(s, dt) {
  const on = !!world.wind && state.mode === 'play' && !s.full && s.wind < 0.995; if (!windEl) { if (!on) return; windEl = document.createElement('div'); windEl.id = 'wind'; windEl.innerHTML = '<i></i>'; document.body.append(windEl); }
  windEl.classList.toggle('on', on); if (!on) { windT = 0; return; } windEl.classList.toggle('out', !!s.winded); windEl.style.setProperty('--w', s.wind.toFixed(3));
  windT -= dt; if (windT <= 0 && !state.paused && (s.winded || s.wind < 0.5)) { const k = s.winded ? 1 : 1 - s.wind * 2; Audio.breath(0.35 + 0.65 * k); windT = 1.05 - 0.4 * k; }
}
function handsView(s, dt, shv) {
  if (P.drawT != null && P.drawT < DRAW.dur) P.drawT += dt;
  const draw = drawIn(P.drawT ?? -1, s.zombie ? null : s.hand, !!SET.motion);
  vmGun.position.z += (-0.54 + (SHIELD.fp.gun.z + 0.54) * shv - vmGun.position.z) * Math.min(1, dt * (s.hand === 'm24' ? 6 : 12));
  const gx0 = s.hand === 'pistol' ? 0.22 : 0.26;
  vmGun.position.x = gx0 - 0.04 * braceK(world, s) + (SHIELD.fp.gun.x - gx0) * shv + Math.sin(performance.now() / 900) * 0.004 + (s.crawl ? Math.sin(performance.now() / 180) * 0.012 : 0);
  const flag = s.carry && world.flags ? world.flags.find(f => f.carrier === s) : null;
  wristWatch.draw({ face: 'rest', menu: wrist.menu, word: wrist.word, kept: tellKeeps(), clock: $('clock').textContent, seconds: wrist.seconds, level: ear ? ear.level() : wrist.talking ? Math.min(1, VOICE.level * 8) : 0, talk: wrist.talking, live: wrist.talking ? liveWords() : null, free: wrist.free, flat: wristWatch.flat, flatTall: wristWatch.flatTall, low: !!SET.mapTurn, map: modelBig() ? null : mapC, fresh: !(SET.watchUsed >= 3) }, performance.now());
  if (GH.on || DRV.inside) { updateViewModel({ worn: watchWorn(), watch: armUp(), mounted: false, draw: null, hand: null, blade: false, carry: false, flagSwing: 0, flagColor: null, zombie: false, frozen: false, out: false, grab: false, crawl: false, hold: false, free: true, guard: false, reach: GH.on && GH.hold ? 'on' : 'off', bolt: 0, grenades: 0, scoped: false, slashT: 0, throwT: 0, arc: null, me: s, shield: 0, aim: 0, move: null }, dt); return; }
  const cling = s.clings ? clingAt(world, s, camera.getWorldDirection(_v)) : null; // (on top of the car: a hand on its roof)
  updateViewModel({ slab: !!s.slab, worn: watchWorn(), watch: armUp() && P.scopeK <= SCOPE.ring, mounted: s.mount != null, draw, hand: s.hand, blade: s.blade, carry: !!s.carry, flagSwing: s.carry ? flagSwing(s, world.tick, performance.now()) : 0, flagColor: flag ? world.armies[flag.side].color : null, zombie: s.zombie, frozen: s.fr.arms, out: s.full,
    cling, grab: !!cling || !!(s.grab && s.contact) && !onSoles(s), crawl: !!(s.crawl && s.contact) && !onSoles(s), /* (on his feet it is his legs that go, and his hands are free of the ground) */ run: runLook(s), hold: !!s.hold, free: handsFree(s), cuffed: isHeld(world, myPilot) && world.chase.phase === 'caught' ? 1 + (world.chase.strain || 0) : isHeld(world, myPilot) && world.chase.cuffed ? 1 : world.chase && world.chase.men && world.chase.men[myPilot] && world.chase.men[myPilot].cuffed ? 1 : 0, guard: !!s.guard, brace: s.hand === 'blade' ? 0 : braceK(world, s), asked: twoHands(s), two: onHilt(s) && !(!s.contact && !s.arc && RUNL.drive > 0.4), /* (a jump out of a sprint: the key that sprints is the one for both hands, and he is in the middle of his stride) */ side: swordSide(world, s), reach: HC.grab, bolt: draw ? draw.bolt : boltOf(s), grenades: s.grenades || 0, scoped: P.scopeK > SCOPE.ring, slashT: P.slashT, throwT: P.throwT, arc: s.arc ? s : null, me: s, shield: shv, aim: s.hand === 'm24' ? P.scopeK : (P.aimK || 0), move: SET.motion && state.mode === 'play' ? handMove(s, dt) : null }, dt);
}
/* weight in your own view (the motion setting off leaves none of it): a slight bank into a hard turn under gravity, a hit-pause of a couple of frames
   when a blade bites, and hands that lag a fast turn, bob with the walk, kick on a hit and pull in as a rope fires. None of it moves the aim, which is P's */
const CAM = { pv: V3(), acc: V3(), bank: spring(), aq: new THREE.Quaternion(), p: V3(), q: new THREE.Quaternion(), sway: V3(), swayV: V3(), phase: 0, bob: spring(), wbank: spring(), wpv: V3(), wid: -1 };
const _sw = V3(), _dq = new THREE.Quaternion(), _bob = { x: 0, y: 0 };
// the sideways force a soldier feels, seen along `right`, from its velocity frame to frame (pv: the last velocity, kept by the caller)
function sideForce(s, pv, right, dt) { if (!(dt > 0)) return 0; _sw.subVectors(s.vel, pv).divideScalar(Math.max(dt, 1 / 240)); pv.copy(s.vel); if (_sw.lengthSq() > 3600) _sw.setLength(60); return _sw.dot(right); }
function viewWeight(s, dt) {
  const mo = !!SET.motion && state.mode === 'play' && !state.paused, now = performance.now();
  _cr.set(1, 0, 0).applyQuaternion(camera.quaternion); const lat = sideForce(s, CAM.pv, _cr, dt);
  springTo(CAM.bank, mo && gravOn() && !s.contact && isActive(s) ? bankOf(lat) : 0, BANK.omega, dt); if (Math.abs(CAM.bank.x) > 1e-4) camera.quaternion.multiply(_q.setFromAxisAngle(Z_AXIS, -CAM.bank.x));
  if (mo && now < FX.pauseUntil) { FP_OFF.add(CAM.p).sub(camera.position); /* (your body stays with the held picture: it flew on, and after a hard blow its arms came down from the top of the view) */ camera.position.copy(CAM.p); camera.quaternion.copy(CAM.q); } else { CAM.p.copy(camera.position); CAM.q.copy(camera.quaternion); }
  // how fast the view turns, from the aim's own turn this frame, in the view's frame
  aimQ.copy(P.bodyQ).multiply(_q.setFromAxisAngle(X_AXIS, P.pitch)); if (CAM.fresh) { CAM.aq.copy(aimQ); CAM.fresh = false; } _dq.copy(CAM.aq).invert().multiply(aimQ); if (_dq.w < 0) { _dq.x = -_dq.x; _dq.y = -_dq.y; _dq.z = -_dq.z; _dq.w = -_dq.w; } CAM.aq.copy(aimQ);
  const yr = dt > 0 ? 2 * _dq.y / dt : 0, pr = dt > 0 ? 2 * _dq.x / dt : 0;
  _sw.set(mo ? -swayOf(yr) : 0, mo ? swayOf(pr) : 0, 0); springVec(CAM.sway, CAM.swayV, _sw, SWAY.omega, dt, SWAY.zeta);
  const walking = mo && gravOn() && !!s.contact && !!s.crawl && s.vel.length() > 0.3; if (walking) { const G = s.anim && s.anim.ground; CAM.phase = runsHere() && G && G.W ? 2 * Math.PI * G.W.phase : strideStep(CAM.phase, s.vel.length(), dt); } springTo(CAM.bob, walking ? 1 : 0, 8, dt); bob(CAM.phase, CAM.bob.x, _bob);
  const hit = mo ? kick((now - FX.vmKickT) / 1000, 0.22) : 0, pull = mo ? kick((now - FX.vmPullT) / 1000, 0.3) : 0;
  const w = (1 - 0.85 * (P.aimK || 0)) * (1 - 0.7 * braceK(world, s)); // (the sights at your eye hardly sway, and the weapon in both hands sways less)
  swayViewModel((CAM.sway.x + _bob.x) * w, (CAM.sway.y + _bob.y - pull * 0.015) * w - 0.05 * (P.rollK || 0), hit * 0.05 + pull * 0.045 + 0.07 * (P.rollK || 0), (CAM.sway.y * 1.6 + hit * 0.12) * w, -CAM.sway.x * 1.4 * w, CAM.sway.x * 1.2 * w);
}
function introCamera(dt) {
  const it = state.intro; it.t += dt; const u = clamp(it.t / it.dur, 0, 1); const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const start = V3(0, 0, GATE_Z[mySide()] - Math.sign(GATE_Z[mySide()]) * -(CORRIDOR - 1.2)); const end = mySoldier().pos.clone().addScaledVector(Y_AXIS, EYE);
  camera.position.lerpVectors(start, end, e); camera.quaternion.copy(P.bodyQ); camera.fov = fitFov() + (1 - e) * 10; camera.updateProjectionMatrix();
  if (u > 0.55) $('hud').classList.remove('dim');
  // your hands, as you fly in: what you really carry, on its clip until the last moment, then drawn so it is up as control begins
  { const s = mySoldier(); if (it.dur - it.t <= DRAW.dur) drawNow(); FP_OFF.set(0, 0, 0); FP_EYE.set(0, 0, 0); swayViewModel(0, 0, 0, 0, 0, 0); knees.forEach(k => { k.visible = false; }); handsView(s, dt, 0); }
  if (u >= 1) beginPlay();
}
function skipIntro() { if (state.mode === 'intro') { state.intro.t = state.intro.dur; introCamera(0); } }
const keepInRoom = p => { p.clamp(V3(-H + 2, -H + 2, -H + 2), V3(H - 2, H - 2, H - 2)); if (world.round && p.length() > SPHERE_R - 3) p.setLength(SPHERE_R - 3); };
function outroCamera(dt) {
  const o = state.outro; o.t += dt; const u = clamp(o.t / o.dur, 0, 1);
  const ang = u * 1.6 + 0.4; const r = 9 + u * 6; const f = o.focus;
  camera.position.set(f.x + Math.cos(ang) * r, f.y + 3 + u * 3, f.z + Math.sin(ang) * r);
  for (const st of world.stars) { const p = camera.position; if (p.x > st.min.x - 1 && p.x < st.max.x + 1 && p.y > st.min.y - 1 && p.y < st.max.y + 1 && p.z > st.min.z - 1 && p.z < st.max.z + 1) p.y = st.max.y + 2; }
  keepInRoom(camera.position);
  camera.lookAt(f); camera.fov = fitFov(); camera.updateProjectionMatrix();
  if (u >= 1) showEnd();
}
function attractCamera(now) {
  const t = now / 1000; const c = V3(); let n = 0; for (const s of world.soldiers) if (!s.full) { c.add(s.pos); n++; } if (n) c.divideScalar(n);
  camera.position.set(Math.sin(t * 0.07) * 46, 14 + Math.sin(t * 0.05) * 12, Math.cos(t * 0.07) * 46); camera.lookAt(c); camera.fov = fitFov(70); camera.updateProjectionMatrix();
}

wireReplay();

wireGhost();


/* ================= main loop ================= */
const ANIM = { ms: 0, n: 0 }; // what drawing the bodies and moving the camera and the hands costs: milliseconds over n frames, read by a check
let freecam = null; // debug only: hold the camera somewhere to look at the world from outside a body
let last = performance.now(), acc = 0, manual = false, fpsN = 0, fpsT = 0, fps = 0, fpsLog = 0, fpsForced = null; renderer.info.autoReset = false;
let tap = null, drawHook = null, seatWas = null; // the debug hook's: a listener round every tick, and the seat a pilot left to watch his own battle
// both: the commands of both players of one machine (duo.js), this page's own among them
// He went through a gate of one of the city's buildings (halls.js): what is shown, heard and flown is the other world from this tick on. The keys he holds stay down and he goes on looking the way he looked, turned where the building turns him
function goThrough(to) {
  handleEvents(); const out = !to.outer, s = to.pilots[seatWas ?? myPilot].soldier, turns = hallTurns(SIM_C.OPEN.halls.find(S => S.map === (out ? world : to).map)); world = to; drainEvents(world); beams.length = 0; dressRoom(); LK.rec.on = false; if (out) lkBegin({ staged: !!SBX.scene && SBX.scene.id.startsWith('case-') });
  if (turns) P.bodyQ.premultiply(_q.setFromAxisAngle(Y_AXIS, Math.PI)); if (out) { lookForward(_stV); P.pitch = Math.asin(clamp(_stV.y, -1, 1)); _stV.y = 0; if (_stV.lengthSq() < 1e-6) _stV.copy(s.fwd); quatFromUpFwdCam(P.bodyQ, V3(0, 1, 0), _stV.normalize()); }
  resetSurfaceView(UP.S); UP.C = newClimbWay(); resetWallView(VW); P.tucked = false; P.charge = null; P.aimAt = null; P.lineAim = P.lineAim2 = null; P.markS = null; P.missAt = 0; freshView(s); for (const m of world.soldiers) { m.ppos = null; m.pturn = null; }
  for (const id of ['frozenbanner', 'gatemark', 'gamemark', 'pingmark', 'gunmark', 'enemymark', 'target', 'lockhint', 'prompt', 'strikecue', 'eta']) $(id).hidden = true; $('enemymark').classList.remove('game'); // (each is put up again by the world it belongs to)
  CALLOUTS.reset(); OUTS.reset(); hideCallout(); renderToons(); Audio.whoosh(1); FX.fovKick = 1.2; dlog('hall', { in: !out, map: world.map });
}
// where everybody is before a tick: the picture is drawn between there and where they are after it
function placesKept(w) { for (const m of w.soldiers) { (m.ppos || (m.ppos = V3())).copy(m.pos); if (m.pilot != null) { (m.pturn || (m.pturn = new THREE.Quaternion())).copy(m.q); (m.paim || (m.paim = V3())).copy(m.aim); } else m.pturn = null; } }
let AHEAD = null; // (two computers: your own doings ahead of the line, ahead.js)
function simStep(both) {
  const root = rootWorld(world), seat0 = root.pilots[seatWas ?? myPilot], held = seat0 && seat0.consumed ? seat0.cmd : null; // what your seat holds from the last tick, for the sandbox's log
  if (SBX.feed && root.sandbox) SBX.feed(root); // the scene's own ops go first on their tick, before your command, as a replay gives them: a key let go on that very tick must mean the same in both
  let asked = null; if (both) both.forEach((c, i) => setCommand(root, i, c)); else if (me()) { const c = buildCommand(); asked = c.sbx; setCommand(root, myPilot, JUMP ? JUMP.ask(c) : c); } if (JUMP) JUMP.keep(root); else if (PAST.tale) tell(PAST.tale, world);
  placesKept(world);
  const tp = root.pilots[seatWas ?? myPilot];
  // a staged battle keeps the commands your seat was given, each that changed what the seat held: with the scene they are the whole battle (trylog.js)
  if (SBX.rec && root.sandbox && tp && !tp.consumed) TRY.logCommand(SBX.rec, root.tick, seatWas ?? myPilot, tp.cmd, held, asked);
  if (!state.online) extrasStep(world); if (tap) tap(world, 0); step(root); if (world.seats) for (const m of world.soldiers) if (m.sits != null || m.glide) seatGo(m, SET.motion && !REDUCED.matches); if (tap) tap(world, 1); if (SBX.rec && root.sandbox) TRY.logHash(SBX.rec, root, stateHash); if (FR) FR.tick();
  if (shownWorld(root) !== world) goThrough(shownWorld(root));
  if (AHEAD) AHEAD.told(); handleEvents();
  if (LK.rec.on && !LK.play) { const t0 = performance.now(); recordTick(LK.rec, world); lkCost(t0); }
  if (state.mode === 'play') tutorialStep(STEP);
}
// the screen stays on through a battle. Browsers offer this on https and localhost only: over plain http the phone sleeps as it always did
let wakeLock = null, wakeBusy = false, wakeRetry = 0;
function keepAwake(on) {
  if (!navigator.wakeLock || wakeBusy || on === !!wakeLock) return;
  if (!on) { wakeLock.release().catch(() => { }); wakeLock = null; return; }
  if (performance.now() < wakeRetry) return; // refused (low battery, say): ask again later, not every frame
  wakeBusy = true;
  navigator.wakeLock.request('screen').then(l => { wakeLock = l; l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; }); }).catch(() => { wakeRetry = performance.now() + 5000; }).finally(() => { wakeBusy = false; });
}
const screenHz = displayHz();
// One error in a screen's code must not freeze the game: the loop is asked for again first, the body runs under a guard, each distinct message is logged once, and the picture is still drawn if the error came before it
const frameErrs = new Set(); let frameDrew = false;
function frame(now) {
  requestAnimationFrame(frame); if (TOGETHER.on) { last = now; return; } frameDrew = false; // (a game for two is open over this one, which stands still)
  try { frameBody(now); }
  catch (e) {
    const msg = String(e && e.message || e); if (!frameErrs.has(msg) && frameErrs.size < 20) { frameErrs.add(msg); console.error('frame:', e); dlog('error', { msg, src: 'frame' }); }
    if (bootDrawn && !frameDrew) { try { render(); } catch (e2) { /* the draw itself is what failed: the next frame tries again */ } }
  }
}
function frameBody(now) {
  if (viewStale) fitView();
  keepAwake(state.mode === 'play' || state.mode === 'intro');
  const gap = (now - last) / 1000, dt = Math.min(gap, 0.1); last = now; if (FR) FR.begin(gap * 1000);
  // a phone draws the battle behind its menus at about 30 fps; the sim below keeps its time either way
  const calm = isTouch && state.attract, skip = calm && !drawAttract(now - GFX.lastDraw); if (!skip) GFX.lastDraw = now;
  // fps is the display's rate, every frame counted, drawn or not, and a long hitch counted at its real length. A gap over a second (boot, waking the phone) is no measured second: it only starts the count again
  const hz = screenHz(gap); fpsN++; fpsT += gap; if (gap > 1) { fpsN = fpsT = 0; GFX.highStreak = 0; } else if (fpsT > 1) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; if ((++fpsLog % 5) === 0) dlog('fps', { fps: +fps.toFixed(1), calls: renderer.info.render.calls, q: GFX.level, ...(me() && state.mode === 'play' ? snap() : {}) });
    // auto quality: one judgement a second while something is on screen. A calm title only draws half its frames and a paused game does no sim, so neither shows there is room to climb
    if (GFX.auto && !document.hidden && (state.mode === 'play' || state.mode === 'attract' || state.mode === 'title')) { const seen = fpsForced ?? fps, was = GFX.level, d = judgeFps(GFX, seen, !calm && !state.paused, hz); if (d) { const to = d < 0 ? stepDown(GFX) : { level: was + d }, q = applyQuality(to.level, `fps ${seen.toFixed(0)}`, to.res); if (state.mode === 'play' && GFX.level !== was) log(d < 0 ? `Graphics set to ${q.name} to keep the frame rate up (Settings to change)` : `Graphics raised to ${q.name}, the frame rate has room (Settings to change)`, 'gold'); } } else GFX.highStreak = 0; }
  pollGamepad(dt); if (!input.pad) menuLit(); if (KL.on) keyFrame(dt); if (CB.busy && state.mode === 'play' && !state.paused) CB.tick(Math.min(dt, 0.1)); stopDraw(dt);
  if (wrist.held && !MW.up && (state.mode !== 'play' || state.paused)) wrist.release(true); // paused, or the battle is over: what was said so far goes
  if (wrist.menu && state.mode !== 'play' && !MW.up) wrist.close();
  earsOpen((!!SET.voice && voiceBy() === 'vosk' || !!PT && PT.on()) && !document.hidden && document.hasFocus()); hearFree();
  MW.draw(); /* a finger has no key for it: the tab at the edge (the test room has its own body to tap) */
  PHONE.draw(state.mode === 'play' || MW.up ? { seconds: wrist.seconds, talk: wrist.talking, live: wrist.talking ? liveWords() : null, free: wrist.free, level: ear ? ear.level() : Math.min(1, VOICE.level * 8), kept: tellKeeps(), face: wrist.face, menu: wrist.menu, word: wrist.word, clock: hourNow(), map: mapOnWatch() && fighting() && !modelBig() ? mapC : null, tab: phoneTab(), hint: isTouch || SET.watchUsed >= 3 ? '' : input.pad ? 'pad' : document.pointerLockElement ? 'key' : '' } : { face: 'rest', tab: phoneTab() }, performance.now());
  document.body.classList.toggle('watchup', armUp()); document.body.classList.toggle('norings', !SET.preview); // (the screen's own map gives way to the watch)
  if (wrist.face !== wristHook.was) { if (wrist.face === 'sent') Audio.tick(0.6); else if (wrist.face === 'done') Audio.chime(2); wristHook.was = wrist.face; }
  const simRate = state.mode === 'outro' ? 0.18 : state.mode === 'play' ? chaseRate(world) : 1;
  // (held: the showreel's next room is having its materials built, see reelShow. Only behind the title: a battle somebody plays is never held)
  const held = !!REEL.hold && state.attract && state.mode !== 'play'; if (held) REEL.hold.held++;
  const simulating = bootDrawn && !held && (state.mode === 'play' || state.mode === 'outro' || state.attract);
  if (!skip) renderer.info.reset();
  if (PAST.wait && (pad.fire || Math.hypot(pad.lx, pad.ly) > 0.3)) PAST.wait = false;
  if (JUMP && JUMP.wait && (pad.fire || Math.hypot(pad.lx, pad.ly) > 0.3)) JUMP.go(); // (keys, mouse and touch are its own to hear)
  if (state.online) {
    // the server steps the world; we send input and draw the mirror it keeps in step
    // (while the last freeze is shown again the room's own world is not the one on screen: it is still kept in step, and what happens in it goes unplayed)
    if (net && LK.play && net.world === LK.real) { net.frame(null); drainEvents(LK.real); }
    else if (net && net.world === world) { net.frame(me() && state.mode === 'play' ? buildCommand() : null); handleEvents(); if (net.retrying) flashStatus(WORDS.mp.lost); else if (net.stale()) flashStatus('Connection to the room is stalling'); }
    for (const m of world.soldiers) m.rpos = null; setArcAlpha(world.age || 0); // (a mirror's tick is the last snapshot's: a swing is drawn at its age past that, from the wind-up to the recovery, or it steps 20 times a second)
  }
  netReadout();
  if (!state.online) {
    if (AHEAD) DUO.frame(); // (stepped here, or what you do would be drawn a picture late)
    if (simulating && !state.paused && !manual && !WAIT.on && !(DUO && DUO.on) && !(JUMP && JUMP.wait) && !PAST.B && !PAST.wait ) { acc += dt * simRate * (TIMES[GH.time] || 1); let n = 0; while (acc >= STEP && n < 6) { simStep(); acc -= STEP; n++; } if (n === 6) acc = 0; }
    // draw between the last two ticks, so motion is smooth on a display faster than the 60 Hz sim
    const alpha = clamp(acc / STEP, 0, 1); setArcAlpha(alpha); if (AHEAD) slipOn(world, dt);
    for (const m of world.soldiers) { if (!m.ppos || m.ppos.distanceToSquared(m.pos) > 9) { m.rpos = null; m.rturn = m.raim = null; continue; } (m.rpos || (m.rpos = V3())).lerpVectors(m.ppos, m.pos, alpha); if (m.slip) m.rpos.add(m.slip);
      // a player's body turns with the mouse, a step a tick: drawn between the two as well, or his hands and his weapon tremble on a display that is no multiple of 60 Hz (tools/pose-rate.cjs)
      if (m.pilot != null && m.pturn) { (m.rturn || (m.rturn = new THREE.Quaternion())).slerpQuaternions(m.pturn, m.q, alpha); (m.raim || (m.raim = V3())).lerpVectors(m.paim, m.aim, alpha).normalize(); } else m.rturn = m.raim = null;
      if (m.sits != null || m.glide) seatGlide(m, dt, SET.motion && !REDUCED.matches); } // (down on to a seat and up from it: seatpose.js)
  }
  if (PAST.B) { backFrame(gap); if (PAST.B) setArcAlpha(world.age || 0); }
  if (LK.due) lkDue(); if (LK.play) lkFrame(gap); // the last freeze again: begun here, between two frames' ticks, and moved on by the time that has really passed
  reelAhead(gap); // the title's showreel: the cut to its next clip, or back to the ordinary battle
  if (state.attract && (world.result || world.time > 400)) startTitle(); // it runs behind every menu: the screen stays what it was
  const s = mySoldier();
  bind(world); // the hands find the surfaces they hold with the sim's own geometry queries
  // the hand and the guard by the crosshair (handcue.js): read here, before the view model takes its reach; drawn after the camera has moved
  const hcOn = !!s && !freecam && !state.watching && !state.paused && state.mode === 'play' && !LK.play && isActive(s); if (hcOn) handTick(HC, s, (o => o && !o.full && !o.orb && s.army && o.army.side !== s.army.side && swordOut(s) || twoHands(s) ? null : o)(bodyInReach(s)), /* (a live enemy is struck, not held, with the sword out; and two hands on it hold nobody) */ guardHeld(), performance.now() / 1000, !world.gravity && canPick(s) ? (world.loose && world.loose.length && looseNear(s, LOOSE.reach, world)) || magNear(s, LOOSE.reach, kitOf(s, world), world) : null); else HC.grab = HC.guard = 'off';
  if (FR) FR.mark('rules');
  let animT = performance.now();
  // in your own eyes the suits behind you are not posed. Any other camera (watching, a replay, the film's, a grip's, your free look) sees them all
  if (s !== UNSEEN.who) { UNSEEN.who = s; UNSEEN.wait = 3; } else if (UNSEEN.wait > 0) UNSEEN.wait--; // (another body, another place: the last frame's camera says nothing about this one)
  if (state.mode === 'intro') TP.T.k = TP.k = 0; NEAR.value.w = 0; // (play begins in your own eyes and goes out from there)
  TP.on = (state.mode === 'play' || state.mode === 'pause' || TP.on) && !state.attract && !state.watching && !freecam && !LK.play && state.mode !== 'intro' && state.mode !== 'outro' && thirdMay(s);
  UNSEEN.on = !GH.on && !TP.on && !UNSEEN.wait && state.mode === 'play' && !!s && !freecam && !state.attract && !state.watching && !LK.play && !CLIP.rec && !drawHook && !(GRIP_CAM.k > 0);
  extrasFrame(dt); renderSoldiers(world, (freecam && freecam.hide) || (INS.on ? INS.hide : state.mode === 'intro' || ((ownEyes() || (TP.on && P.scopeK > SCOPE.ring * HIDE_AT)) && !freecam) ? s : null), state.attract || state.watching || LK.play ? null : mySide(), P.selected, dt, TP.on ? s : null);
  ANIM.ms += performance.now() - animT; ANIM.n++; if (FR) FR.mark('suits');
  renderEdits(world); // (boxes a sandbox op changed: drawn again where they changed)
  renderBlades(world, dt); renderGrenades(world, dt); renderLoose(world, dt); renderFlags(world, s && !freecam && !state.watching && ownEyes() ? s : null); renderGuns(scene, world, camera, s && !freecam && !state.watching && ownEyes() ? s : null, armUp() || watchUp() > 0); if (world.vents) pulseVents();
  // (the battle behind a menu is nobody's own view: no hands and no weapon in front of the camera)
  viewModel.visible = !freecam && !TP.on && !state.watching && !state.attract && !LK.play && !(s && s.mount != null && !watchUp() && !armUp()); speedFx(null); FX.wind = FX.pull = DRV.near = 0; if (INS.on && !GH.on) inspectOff(); // updateCamera sets them again for your own view
  if (freecam) { reelLensOff(); camera.position.copy(freecam.p); if (freecam.u) camera.up.copy(freecam.u); camera.lookAt(freecam.t); camera.up.set(0, 1, 0); camera.fov = 50; camera.updateProjectionMatrix(); }
  else if (state.mode === 'intro') introCamera(dt);
  else if (LK.play) lkCamera(dt);
  else if (state.mode === 'outro') outroCamera(dt);
  else if (state.watching) { watchCamera(dt); if (state.mode === 'play') watchHud(dt); }
  else if (state.attract && REEL.on) reelCamera(dt);
  else if (state.attract || !s) attractCamera(now);
  else if (GH.on) { ghostCamera(dt); if (INS.on) inspectCamera(); if (state.mode === 'play') updateHud(dt); }
  else { animT = performance.now(); updateCamera(dt); footSounds(); ANIM.ms += performance.now() - animT; if (state.mode === 'play') updateHud(dt); }
  if (state.mode !== 'play') showPreview(null);
  if (state.attract && !freecam) MB.titleCam(camera, dt); // (just through the back of the menu: from there into the title's camera)
  if (LT.on) liveFrame(dt);
  MB.show(state.late && GH.on && state.mode === 'play' && !state.online && !state.watching);
  ghostHud();
  for (let i = 0; i < 2; i++) { const a = i ? P.lineAim2 : P.lineAim, on = s && !freecam && markShown({ playing: state.mode === 'play', watching: state.watching, paused: state.paused, hint: SET.preview, aim: a }), at = on && a.body !== s && (a.body ? a.body.rpos || a.body.pos : a.car ? carAt(a.car, MARK_AT[i]) : a.up ? lowered(a.at, camera.position, Math.asin(Math.max(-1, Math.min(1, camera.getWorldDirection(_mk).y))) + camera.fov * Math.PI / 360, MARK_AT[i]) : a.at); // the rope's mark, on what a rope would catch (a body is followed as it moves)
    renderAimMark(at || null, at ? markSize(camera.position.distanceTo(at)) * (world.mv && world.mv.rope.swing ? MARK.pair : 1) : 0, i); }
  drawHandCue(HC, hcOn, camera, performance.now() / 1000);
  if (FR) FR.mark('hud');
  bladeAir(now);
  ribbons = renderLines(world, ownEyes() && !freecam ? s : null, state.paused && !state.online ? 0 : LK.play ? dt * LK.play.rate : dt); Audio.wind(FX.wind, FX.pull, gravOn() && (state.mode === 'play' || state.mode === 'outro')); Audio.carHum(DRV.speed, DRV.near, state.mode === 'play' || state.mode === 'outro');
  updateFx(LK.play ? dt * LK.play.rate : dt); // (slowed with the replay: a beam is still there to be seen)
  if (FR) FR.mark('effects');
  if (state.mode === 'play') startGuns(); // (once: the gun models, if the title's battle never came in)
  airFrame(state.mode === 'play' ? world : null, !GH.on && mySoldier() || null, performance.now() / 1000); riverFrame(state.mode === 'play' ? world : null, camera.position, performance.now() / 1000); // (the river: riverplay.js)
  gameFrame(world, state.paused ? 0 : dt, state.mode === 'play'); // (the games on the roofs: gameplay.js)
  { const s = world && mySoldier(), at = pingFrame(world, s, camera, now / 1000, dt), el = $('pingmark'), on = !!at && state.mode === 'play'; if (el.hidden === on) el.hidden = !on; if (on) placeMarker(el, at.pos, $('pingdist'), WORDS.watch.apps.pings[at.id] || at.name); } // (the way to the place he asked for on the phone: ping.js)
  peopleFrame(state.mode === 'play' ? world : null, camera.position, now, state.paused ? 0 : dt); // (the people in the streets: peopleplay.js)
  gorillaFrame(state.mode === 'play' ? world : null, world && mySoldier(), camera.position, now, state.paused ? 0 : dt); // (the gorilla: gorillaplay.js)
  robotFrame(state.mode === 'play' ? world : null, camera, now, state.paused ? 0 : dt); // (the annoying robot companion: robotplay.js)
  chaseFrame(world, state.paused ? 0 : dt, now, state.mode === 'play', myPilot); // (the police: chaseplay.js)
  if (drawHook && world && !skip) drawHook(world); // a tool's own hook, just before the picture is drawn
  // (asked again here: the cut is made further up in this very frame, and its first picture is the one that must wait)
  if (!skip && bootDrawn && !(REEL.hold && state.attract && state.mode !== 'play')) { const rt0 = performance.now(); if (FR && FR.timer) FR.timer.begin(); frameDrew = true; render(); dialOnGlass($('wristdial')); if (FR && FR.timer) FR.timer.end(); if (CLIP.rec) clipFrame(); const rms = +(performance.now() - rt0).toFixed(1); if (REEL.timing) { REEL.timing.drawMs = rms; REEL.timing.programs[2] = renderer.info.programs ? renderer.info.programs.length : 0; REEL.timing = null; } if (!titleShown) { const B = REEL.times.boot; if (!titleFrames) { B.draw1Ms = rms; B.draw1At = +rt0.toFixed(0); } else { B.draw2Ms = rms; B.litAt = +performance.now().toFixed(0); startGuns(); B.programs = renderer.info.programs ? renderer.info.programs.length : 0; } if (++titleFrames >= 2) { titleShown = true; $('title').classList.add('lit'); $('title').classList.remove('now'); } } }
  if (FR) { FR.mark('draw'); FR.end(state.mode === 'play' && !state.paused && !manual && !WAIT.on); }
}
// the first picture is drawn: the title's logo and menu come in with it. Play is lit again, because a button not yet shown could not take the light when the title was set up
// (the menu comes up at once, over a dark still of the room (style.css, `#title:not(.lit)`): the first picture builds every material and takes most of a second. The still gives way
// to the battle with the second picture drawn)
let titleShown = false, titleFrames = 0, bootDrawn = false;
/* The page's first title: the menu is shown with no rise, the browser is given two frames to paint it (`menuPainted`), and only then are the room's materials built, in the background
   where the browser can (render.js warmScene), and the battle drawn and stepped (`bootDrawn`; three seconds at most). Built straight away, they held the page for most of a second
   before the menu had ever been painted */
function bootPaint() {
  const B = REEL.times.boot, go = () => { if (bootDrawn) return; bootDrawn = true; B.warmAt = +performance.now().toFixed(0); last = performance.now(); };
  $('title').classList.add('now'); titleUp(); setTimeout(go, 3000);
  requestAnimationFrame(() => requestAnimationFrame(() => { B.menuPainted = +performance.now().toFixed(0); warmScene(camera, !!(world && world.flags)).then(go, go); }));
}
function titleUp() { REEL.times.boot.menuAt = +performance.now().toFixed(0); $('title').classList.add('ready'); if (state.mode === 'title' && !$('title').hidden && (!document.activeElement || document.activeElement === document.body)) $('startBtn').focus({ preventScroll: true }); }
const AUTO_START = isTouch ? 1 : 2; // a phone starts at Medium; auto quality climbs or steps down from there
applyQuality(SET.quality < 0 ? AUTO_START : SET.quality, 'startup');
// a rotating phone can report the old size at the event, so every event that may mean a new size only marks it, and the next frame reads the size
let viewStale = false, wasTall = innerHeight > innerWidth;
const markView = () => { viewStale = true; };
for (const on of [window, window.visualViewport]) if (on) on.addEventListener('resize', markView);
window.addEventListener('orientationchange', markView);
function fitView() {
  viewStale = false; resize();
  const tall = innerHeight > innerWidth; if (tall === wasTall) return; wasTall = tall;
  if (!tall) $('turnhint').hidden = true; else if (isTouch && state.mode === 'play') turnHint(); else if (isTouch) flipOnMenu = true;
}
resize();

// watch a battle of your own with the game's watching camera, and take your seat back. While you watch, your suit gets no command: it is as a watcher has it, no pilot on this page
function spectateOwn(on) {
  on = !!on; if (!world || state.online || on === state.watching || (on && state.mode !== 'play')) return state.watching;
  if (on) { const p = me(); if (p) setCommand(rootWorld(world), myPilot, { q: p.cmd.q, aim: p.cmd.aim }); seatWas = myPilot; myPilot = -1; if (document.pointerLockElement) document.exitPointerLock(); }
  else { myPilot = seatWas ?? 0; seatWas = null; $('touch').hidden = !isTouch; }
  state.watching = on; document.body.classList.toggle('watching', on); $('watchbar').hidden = !on; $('watchlist').hidden = true;
  if (on) beginWatch(); return on;
}
// (while the last freeze is shown again the battle's own world is put by: it is still the battle)
const sbxWorld = () => rootWorld(LK.real || world), sbxOn = () => !!SBX.scene && !!sbxWorld() && sbxWorld().sandbox && !state.online;

const HOME_LINK = '#penthouse';
/* ================= staged battles (scenes.js, cases.js) ================= */
// A staged battle is a scene and the commands your seat was given in it: it is built, restarted and replayed by the rules' own replay, and this page never edits the world
// seat: the player takes his seat even where the scene holds it out of the way (a page module's play(id, { seat: true }), extras.js); left out, such a scene is watched
function enterScene(scene, soon = true, seat = false) {
  { const k = scene.world && (scene.world.chase === true || scene.world.chase === 'calm') && (DUO ? DUO.caught(caughtAs()) : caughtAs()); if (k) scene = { ...scene, world: { ...scene.world, chase: k } }; } // (somebody caught stays caught: the chase opens in his cell, chaseplay.js)
  const w = playScene(scene, [], { old: sbxWorld() && sbxWorld().sandbox ? sbxWorld() : null }); drainEvents(w); // (what happened before you came in is over: not ten seconds of shots and sounds in your first frame)
 
  startBattle(scene.world.battle ?? 0, { world: w, staged: scene.id.startsWith('case-') }); SBX.scene = scene; SBX.seat = seat === true; SBX.rec = TRY && TRY.makeRec(); SBX.feed = sceneFeeder(scene); if (soon) skipIntro();
  if (SBX.kit && w.map !== 'penthouse' && !DUO && !w.sv && !scene.id.startsWith('case-') && !(w.chase && w.chase.phase === 'jail')) { OPS.push({ op: 'kit', ...SBX.kit }); if (SBX.kit.arms) document.body.dataset.arms = SBX.kit.arms; }
  const s = mySoldier(); faceScene(scene, s); if (soon && !seat && s && s.pos.lengthSq() > 250 * 250 && !(cityRoom(world.map) && s.pos.lengthSq() < 600 * 600)) spectateOwn(true); // a scene that holds your seat out of the way is watched
}
// a test moment, or one of the Open City's, or the Penthouse, that says which way he faces (its first `set` of your seat) opens with him looking that way: once, as it opens, and never again
function faceScene(scene, s) {
  if (!s || !/^(?:(?:case|open)-|penthouse$)/.test(scene.id)) return; let f = null; for (const t of Object.keys(scene.ops || {}).sort((a, b) => a - b)) { const o = scene.ops[t].find(q => q.op === 'set' && q.id === s.id && q.face); if (o) { f = o.face; break; } }
  if (!f || Math.hypot(f[0], f[2]) < 1e-3) return; P.bodyQ.setFromAxisAngle(Y_AXIS, Math.atan2(-f[0], -f[2])); freshView(s);
}
function loadScene(id, seat = false) { if (DUO && id !== DUO.scene) return; const sc = typeof id === 'string' ? SCENE[id] : id; if (!sc || state.online) return; if (state.watching) spectateOwn(false); enterScene(sc, true, seat === true); }
/* the Sandbox (the title's button; Cube, on the watch): the small cube, every weapon and two dummies, a battle of your own with nothing else on screen */
function enterSandbox() { Audio.init(); loadScene('sandbox'); lockMouse(); }
function enterPlayground() { Audio.init(); loadScene('playground'); lockMouse(); }
function enterCity() { Audio.init(); loadScene('city3'); lockMouse(); }
/* the behaviour experiments (rules in sbxbehave.js): each in any battle of your own (never online, never the title's), and only while it is on in the watch's Experiments.
   They turn a key or a button into a command the rules already know, so nothing of them is in the rules, the wire or a recording but that command. Off, none of this runs */
const ownNow = () => !!world && !state.online && !state.attract && !(state.training && !state.practice);
const behaveOn = id => ownNow() && on(id);
// the ops an experiment asks of your own battle when it is turned on or off there
function behaveOps(id, v) { if (!ownNow()) return; if (id === 'brace' || id === 'prone') OPS.push({ op: id, on: v }); if (id === 'grabuse') { const s = mySoldier(); if (s) OPS.push(v ? { op: 'set', id: s.id, ice: 'arms' } : { op: 'set', id: s.id, weapon: 'all' }); } }
/* an experiment turned on or off (the watch's Experiments) */
function expTurn(id, v) { setExp(id, v); behaveOps(id, !!v); if (id === 'firstMinute' && v) store.set('fmPending', true); }
const usableHere = s => !!s && (canReclaim(world, s) || (!!world.guns && !!gunInReach(world, s)));
function handsNow() { if (canAct() && !handsFree(mySoldier())) P.pendingStow = true; }
// a key pressed in play, before the game's own handling: true when an experiment took it
function behaveKey(e, act, s) {
  if (!ownNow() || !s || !isActive(s)) return false;
  if (behaveOn('hands') && (e.code === 'Digit0' && (!act || act === 'squadAll') || act === 'stow')) { handsNow(); return true; }
  if (act === 'grab' && behaveOn('grabuse')) { bind(world); if (shiftPress({ usable: usableHere(s), holding: !!s.hold || !!(s.grab && s.contact) }) === SHIFT.use) { GU.used = true; useAction(); return true; } return false; }
  if (act === 'lay' && behaveOn('mines')) { MK.press(performance.now() / 1000); return true; }
  if (behaveOn('capstalk') && e.code === 'CapsLock') { if (!e.repeat) talkDown(); return true; } // Caps speaks, beside the key of Talk
  return false;
}
function behaveKeyUp(e) {
  if (e.code === KEY.grab || (e.code === 'ShiftRight' && KEY.grab === 'ShiftLeft')) GU.used = false;
  if (e.code === KEY.lay && MK.down) { const s = mySoldier(), r = MK.release(performance.now() / 1000, !!s && !(s.mines > 0)); if (r === 'lay') layMine(); else if (r === 'detonate') setOffMines(); }
  if (behaveOn('capstalk') && e.code === 'CapsLock') talkUp();
}
// free hands (the rules' handsFree), wherever there are ropes: the trigger and the blade's button are a rope from each hand, whatever they are on (the mouse, a phone, a pad).
// What was pressed keeps its rope until it is let go (RM, by the button), whatever is in the hands by then
const ropeHands = s => isActive(s) && handsFree(s) && s.mount == null && world.lines !== false && !GH.on;
function freeRope(key, side) { if (state.mode !== 'play' || state.paused || !me() || !ropeHands(mySoldier())) return false; lineDown(side); RM[key] = side; return true; }
function freeRopeUp(key) { const side = RM[key]; if (!side) return false; RM[key] = 0; lineUp(side); return true; }
// a mouse button pressed in play: true when it is a rope. The left button is the left rope and the right one the right; the wheel press only as an experiment
function behaveMouse(button) {
  if (state.mode !== 'play' || state.paused) return false; const s = mySoldier(); if (!s || !isActive(s) || GH.on) return false;
  if (button === 1 && behaveOn('wheel')) { lineDown(1); RM[1] = 1; return true; }
  return button !== 1 && freeRope(button, button === 0 ? -1 : 1);
}
// every command: the mines key's hold is long enough
function behaveTick() { if (MK.down && MK.tick(performance.now() / 1000) === 'detonate') setOffMines(); }
// the window went away: nothing an experiment held stays held
function behaveLetGo() { GU.used = false; MK.cancel(); for (const k in RM) freeRopeUp(k); }

// Restart on the spot: a staged battle from its scene; any other battle of your own built again with the same settings. Never online
function restartOnSpot() {
  if (DUO) { DUO.again(); return; } if (state.online || state.attract || !world) return; if (JUMP) { state.paused = false; state.mode = 'play'; showOnly(null); JUMP.again(world); return; } if (state.watching) spectateOwn(false);
  if (sbxOn()) { enterScene(SBX.scene, true, SBX.seat); lockMouse(); return; } // (a scene opened with its seat taken is restarted the same way)
  if (state.late) SBX.last = { n: world.battle, opts: againOpts(world) }; // (the side of the body you are in now)
  if (!SBX.last) return; const { n, opts } = SBX.last; startBattle(n, opts); skipIntro(); lockMouse();
}
// what has been played since the scene began, as a recording src/sim/scenes.js replays; null in any other battle, and in a build without the test room
const sceneRecording = () => sbxOn() && SBX.rec ? TRY.recording(SBX.scene, SBX.rec, sbxWorld(), stateHash) : null;

/* ================= screens ================= */
const screens = ['title', 'board', 'modes', 'pause', 'tell', 'end', 'settings', 'mp', 'help', 'news', 'get', 'credits', 'hudedit', 'touchedit'];
// the title arrives with Play lit, so Enter, Space or the pad's A starts a battle; its menu rises in unless the motion setting is off
function showOnly(id) {
  if (id !== 'hudedit' && document.body.classList.contains('hudedit')) { HUDED.close(); $('hud').hidden = hudWas; }
  if (id !== 'touchedit' && KEYED.on) { KEYED.close(); $('touch').hidden = touchWas; }
  if (id === 'end') lkButtons();
  if (id) $('turnhint').hidden = true;
  for (const s of screens) $(s).hidden = s !== id; if (id === 'end' || id === 'mp' || id === 'help') $(id).scrollTop = 0; /* (it kept the last one's place: a result opened with its headline off the top) */ if (id === 'title') { Music.setMode('title'); /* every way back to the title, so a mode set on leaving a battle (end, low) never stays on it */ $('title').classList.toggle('still', !SET.motion); $('startBtn').focus({ preventScroll: true }); } }
// when the menu came up (Esc twice at once is one press); the button that asks Sure?; Esc's resume whose mouse the browser may refuse
let pausedAt = 0, sureT = 0, sureBtn = null, softLockUntil = 0;
function disarmPause() { clearTimeout(sureT); if (sureBtn) { sureBtn.classList.remove('sure'); sureBtn.textContent = sureBtn.dataset.was; sureBtn = null; } }
function togglePause(force) {
  if (LT.on) { liveOff(); return; }
  if (state.mode !== 'play' && state.mode !== 'pause') return;
  disarmPause(); pausedAt = performance.now();
  state.paused = force === undefined ? !state.paused : force; releaseTouch();
  state.mode = state.paused ? 'pause' : 'play'; P.charge = null; P.bladeHold = null; keys.clear(); tuckUp(); P.lineAim = P.lineAim2 = null; P.markS = null; P.assist = newAimAssistState(); P.manualLook = 0; // the rope's mark is looked up afresh on resume
  { const eye = document.querySelector('#pause .eyebrow'), w = state.watching; eye.textContent = w ? WORDS.pause.eyebrowWatching : WORDS.pause.eyebrow; eye.hidden = !eye.textContent; document.querySelector('#pause h2').textContent = w ? WORDS.pause.headingWatching : WORDS.pause.heading; }
  pauseWatch(); $('pauseReplay').hidden = !lkHas(); $('pauseTell').hidden = !tellOn() || state.watching; $('restartBtn').textContent = JUMP ? WORDS.jump.again : WORDS.pause.restart; $('quitBtn').textContent = JUMP ? WORDS.jump.leave : state.watching || state.online ? WORDS.pause.leaveRoom : WORDS.pause.leave;
  copsLabel(); $('restartBtn').hidden = state.online || (state.watching && seatWas == null); // restart: a battle of your own only
  $('pauseLine').textContent = JUMP ? WORDS.jump.paused : state.watching ? say(WORDS.pause.watching, {}, isTouch ? 'touch' : 'key') : state.online ? WORDS.pause.online : WORDS.pause.alone;
  // a pause that did not come from Esc (gamepad Start, a lost tab) must still free the mouse, or Resume cannot be clicked
  if (state.paused && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { } }
  showOnly(state.paused ? 'pause' : null);
  if (state.paused) $(state.watching ? 'quitBtn' : 'resumeBtn').focus({ preventScroll: true }); // Enter and Space press Resume
  if (isTouch) { if (state.paused) $('turnhint').hidden = true; else if (flipOnMenu) turnHint(); flipOnMenu = false; } // not under a menu; a flip made there is answered on the way back
  if (!state.paused && !isTouch && !P.dragLook && !document.pointerLockElement && !input.pad && !state.watching) $('lockhint').hidden = false;
}
// an online battle does not wait for the player: back out of whatever is open over it, as Esc would
function closeBattleMenus() { if (state.mode === 'hudedit') closeHudEdit(); if (state.mode === 'touchedit') closeKeysEdit(); if (state.mode === 'settings') { closeSettings(); } if (state.mode === 'help') closeHelp(); if (state.mode === 'tell') closeTell(); if (state.mode === 'pause') togglePause(false); }
function toggleMute() { const m = Audio.toggleMute(); $('mute').classList.toggle('muted', m); $('mute').textContent = $('pauseSound').textContent = m ? WORDS.sound.off : WORDS.sound.on; }
$('mute').addEventListener('click', toggleMute);
$('pauseSound').addEventListener('click', () => { toggleMute(); Audio.click(); }); // (the sound comes with no key, and #mute has no room on a phone's battle screen)
// the chooser under the title's Play: what one press starts, as the mode (its card's picture and name) and the map it is fought in (the room as drawn with this fight's stars).
// A card that has its own room (the Hull) shows that one; a card that is fought in some rooms only shows the first it allows when the stored one is not among them, as Modes does
function renderPlayLine() {
  const F = modeFacts(MSEL.mode), map = shownMap(), name = WORDS.modes.names[MSEL.mode] || F.def.name;
  // a mode that is its own map (the Hull) is named by its kind of battle here, so Mode and Map never say the same thing
  $('chooseMode').textContent = name === MAPS[map] ? F.def.name : name; $('chooseMap').textContent = MAPS[map] || '';
  $('title').classList.toggle('unflown', !flownNow()); renderPicks(); titleSync();
}
// the map Play is fought in: the card's own room (the Hull), else the stored one, or the first a card fought in some rooms only allows, as Modes does
function shownMap() { const F = modeFacts(MSEL.mode); return F.room || (F.rooms && !F.rooms.includes(chosenMap()) ? F.rooms[0] : chosenMap()); }
/* ---- the battle behind the title is the one Play starts: the chosen mode on the chosen map, bots only. Change either and the room behind the menu changes with it ---- */
const pickKey = () => JSON.stringify([MSEL.mode, shownMap(), SET.arms, SET.bodies, SET.nades, SET.mines]);
const TITLE = { key: null, timer: 0 };
// O: out of the menu and into the battle behind it, as a ghost where the camera is (the end screen first gets the title's next battle). The battle becomes one of your own,
// so the ghost may enter a body (and play him) and Restart builds the same kind again; but it is one come into late, so it keeps no record (endBattle: state.late)
const MENU_SEEN = { shot: null }; // the menu as it was read at the last O (menuback.js menuShot)
const FLY_FROM = ['title', 'modes', 'settings', 'news', 'credits', 'end'];
function flyIn(at = null) {
  if (state.online || state.watching || !world) return false; if (!state.attract) startTitle();
  const w = world; w.own = true; if (!jumpIn(w, GHOST)) return false;
  const p = at || camera.position.toArray(), q = camera.quaternion.toArray();
  // where the menu stays: the title camera as it was when O was pressed (it goes on moving; the pane does not). Through the wall there was no menu in sight, so the next title camera, now
  const menu = at ? titlePose() : { p: camera.position.toArray(), q, fov: camera.fov }, shot = at && MENU_SEEN.shot ? MENU_SEEN.shot : (MENU_SEEN.shot = menuShot($('title'), WORDS.hud.ghost.menuBack)); // (read while the menu is still on the screen; through the wall it is only coming in, so the one read at O)
  startBattle(w.battle, { world: w, noIntro: true }); skipIntro(); onTakeover(w.pilots[0].soldier);
  state.late = true; SBX.last = { n: w.battle, opts: againOpts(w) };
  P.bodyQ.fromArray(q); ghostLeave(GH, p, [0, 0, 0], true); document.body.classList.add('ghost'); lockMouse(); Audio.whoosh(0.7);
  MB.place(menu.p, menu.q, menu.fov, camera.aspect, shot); if (!at) { camera.fov = menu.fov; camera.updateProjectionMatrix(); } return true; // (the ghost's wider view opens out from the menu's, ghostCamera)
}
// the title camera's pose at this moment, without moving the camera
function titlePose() { const p = camera.position.clone(), q = camera.quaternion.clone(), f = camera.fov; attractCamera(performance.now()); const r = { p: camera.position.toArray(), q: camera.quaternion.toArray(), fov: camera.fov }; camera.position.copy(p); camera.quaternion.copy(q); camera.fov = f; camera.updateProjectionMatrix(); return r; }
// through the pane from the battle's side: the menu again, the camera going from here to where the menu was and on into the title's own (menuback.js), the menu fading in
function flyToMenu() { MB.handOff(GH.p, camera.quaternion.toArray(), camera.fov); flyBack(); Audio.whoosh(0.5); try { $('title').animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' }); } catch (e) { } }
// what Restart builds from a battle flown into: the same battle, room, sides and arms, from its start, on the side of the body you are in
const againOpts = w => ({ side: mySide() ?? 0, ...(w.map ? { map: w.map } : {}), ...(Number.isInteger(w.team) ? { team: w.team } : Array.isArray(w.team) ? { team: w.team } : {}), ...(typeof w.arms === 'string' ? { arms: w.arms } : {}), ...(typeof w.lines === 'boolean' ? { lines: w.lines } : {}), ...(w.botRespawn != null ? { botRespawn: w.botRespawn } : {}), ...(w.grenadesOn ? { grenades: true } : {}), ...(w.minesOn ? { mines: true } : {}) });
// back to the menu with the battle going on behind it
function flyBack(keepLock = false) { const w = world; ghostOff(); jumpOut(w); if (!keepLock) try { document.exitPointerLock && document.exitPointerLock(); } catch { } /* (through the wall the mouse stays held: let go, its change would come after the next battle began and pause it) */ startBattle(w.battle, { attract: true, world: w }); battleScreenOff(); state.mode = 'title'; showOnly('title'); } // (the battle's screen goes, as toTitle puts it away)
// through the wall: the title's next battle, the ghost coming in at `at`
// online, the dead talk: Enter as a ghost (or watching) opens a line, Enter sends it to everyone in the room (room.mjs say), Esc puts it away. The living say nothing
const mayTalk = () => state.online && !!net && state.mode === 'play' && (state.watching || GH.on);
function deadSayOpen() { const i = $('sayBox'); i.hidden = false; i.value = ''; try { document.exitPointerLock && document.exitPointerLock(); } catch { } keys.clear(); i.focus(); }
function deadSayClose(send) { const i = $('sayBox'), t = i.value.trim(); i.hidden = true; i.blur(); if (send && t && net) net.send({ t: 'say', text: t.slice(0, SAY.max) }); if (state.mode === 'play' && !state.watching) lockMouse(); }
{ const i = $('sayBox'), w = WORDS.hud.ghost.sayHint; i.placeholder = w; i.setAttribute('aria-label', w); i.maxLength = SAY.max; }
$('sayBox').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); deadSayClose(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); deadSayClose(false); } });
function flyNext(at) { FLYING.at = performance.now(); flyBack(true); startTitle(); flyIn(at); }
const FLYING = { at: -1e9 }; // when the last fly-out began: the mouse let go on the way through the title is no reason to pause the next battle (pointerlockchange)
function startTitle() { const m = state.mode, p = startPlan(MSEL, SET.bodies, SET.nades, SET.mines); TITLE.key = pickKey(); clearTimeout(TITLE.timer); startBattle(p.battle, { ...p.opts, attract: true }); state.mode = m; }
// the showreel's clips are all fought in the Sphere: it opens the title only when that is the map chosen, so the room behind the menu is always the one the chooser names
const reelFits = () => shownMap() === 'sphere';
// after a change on a menu, the battle behind it follows, a moment later (a run of presses on an arrow builds one room, not one a press). Only behind a menu, never over a battle somebody plays
function titleSync() { if (TITLE.key === null || pickKey() === TITLE.key) return; clearTimeout(TITLE.timer); TITLE.timer = setTimeout(() => { if (!state.attract || pickKey() === TITLE.key) return; startTitle(); }, 320); }
// an arrow beside the mode or the map: the next one in place, its name shown big over the battle for a moment
function stepPick(kind, d) {
  Audio.init(); Audio.click();
  if (kind === 'mode') { const i = MODE_IDS.indexOf(MSEL.mode); MSEL.mode = MODE_IDS[(i + d + MODE_IDS.length) % MODE_IDS.length]; }
  else { const F = modeFacts(MSEL.mode), L = ROOM_IDS.filter(m => !F.rooms || F.rooms.includes(m)), i = L.indexOf(shownMap()), next = L[(i + d + L.length) % L.length]; SET.map = next; saveSettings(); if (F.room && F.room !== next) MSEL.mode = 'tdm'; } // the Hull's card is its room: another map is a team fight there
  store.set('modesPick', MSEL); renderPlayLine(); roomCard(kind);
}
function roomCard(kind) {
  const c = $('roomCard'); if (!c) return; $('roomCardK').textContent = kind === 'map' ? WORDS.title.map : WORDS.title.mode; $('roomCardName').textContent = kind === 'map' ? $('chooseMap').textContent : $('chooseMode').textContent;
  c.hidden = false; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); clearTimeout(roomCard.t); roomCard.t = setTimeout(() => { c.hidden = true; c.classList.remove('show'); }, 1800);
}
for (const [id, k, d] of [['modePrev', 'mode', -1], ['modeNext', 'mode', 1], ['mapPrev', 'map', -1], ['mapNext', 'map', 1]]) $(id).addEventListener('click', () => stepPick(k, d));
// a phone: full screen, and landscape where the browser lets a page ask for it (it needs the tap that started the battle)
function goFullscreen() {
  const el = document.documentElement;
  try { if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(() => { try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }).catch(() => { }); } catch (e) { }
}
function lockMouse() { if (input.pad) return; if (isTouch) { goFullscreen(); return; } if (!P.dragLook) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } } }
// what a battle puts on the screen, put away as the menu comes back
const BATTLE_SCREEN = ['hud', 'cross', 'strikecue', 'gatemark', 'gamemark', 'pingmark', 'gunmark', 'enemymark', 'touch', 'lockhint', 'frozenbanner', 'introcard', 'prompt', 'target', 'eta', 'wavebanner', 'whipchip'];
function battleScreenOff() { for (const id of BATTLE_SCREEN) $(id).hidden = true; }
function toTitle() {
  if (DUO && DUO.on) { DUO.leave(); return; }
  if (LT.on) liveOff();
  state.paused = false; if (state.online || net) leaveOnline();
  battleScreenOff();
  renderPlayLine(); showOnly('title'); startTitle(); state.mode = 'title'; Music.setMode('title');
}
$('title').addEventListener('click', () => { $('titleNote').hidden = true; });
// the mouse lights the menu item it is over, as the arrows and the pad do, so one item is lit at a time
$('title').addEventListener('pointerover', e => { const b = e.pointerType === 'mouse' && e.target.closest('.menu-item'); if (b && b !== document.activeElement) b.focus({ preventScroll: true }); });
// Play: the fight last set up on Modes, at once, with what Start there would start it with (the Hull for somebody who has set nothing up); its intro card says what it is, and a click skips it
function playChosen() { Audio.init(); Audio.click(); const p = startPlan(MSEL, SET.bodies, SET.nades, SET.mines); startBattle(p.battle, p.opts); lockMouse(); }
// a player nothing says has flown gets the first flight from Play, once: five steps, then that fight
function playFirst() { Audio.init(); Audio.click(); startBattle('train', { first: true }); lockMouse(); }
$('startBtn').addEventListener('click', () => { if (fmDue()) { Audio.init(); Audio.click(); firstMinuteBegin(); } else if (flownNow()) playChosen(); else playFirst(); }); $('firstBtn').addEventListener('click', playFirst);
function closeModes() { state.mode = 'title'; showOnly('title'); }
$('modesBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openModes(); }); $('mapBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openModes(null, 'map'); }); $('modesBack').addEventListener('click', () => { Audio.click(); closeModes(); });
// Training opens in place: the Tutorial and Practice under it
subMenu('trainMenu', 'trainSub', 'extrasMenu', 'extrasSub'); subMenu('extrasMenu', 'extrasSub', 'trainMenu', 'trainSub');
$('trainBtn').addEventListener('click', () => { Audio.init(); Audio.click(); startBattle('train'); lockMouse(); });
$('practiceBtn').addEventListener('click', () => { Audio.init(); Audio.click(); startBattle('train', { practice: true }); lockMouse(); });
$('sandboxBtn').addEventListener('click', () => { Audio.click(); enterSandbox(); });
$('playgroundBtn').addEventListener('click', () => { Audio.click(); enterPlayground(); });
$('pairBtn').hidden = isTouch; $('pairBtn').addEventListener('click', () => { Audio.click(); together({ page: pairsHere() ? 'pair.html' : 'duo.html' }); });
// two players, over this game (together.js): with a friend on another computer where a server is there to join the two, or else on one screen
function pairsHere() { return !!(MP.here && MP.here.multiplayer); }
function together(o) {
  if (TOGETHER.on || DUO || state.online) return; if (state.mode === 'play') togglePause(true); if (document.pointerLockElement) document.exitPointerLock();
  openTogether({ ...o, title: WORDS.duo.title, closed: () => { Audio.hold(false); const b = $(state.mode === 'pause' ? 'resumeBtn' : 'pairBtn'); if (b) b.focus({ preventScroll: true }); } }); Audio.hold(true);
}
// the place he is in, if two can play there: what the watch offers his friend
function placeForTwo() { return !DUO && !isTouch && !state.online && !state.watching && !state.training && fighting() && pairsHere() ? gameAt(SBX.scene && SBX.scene.id, state.battle, world.map, MODE_IDS) : null; }
// a friend's link: the card opens as soon as the title is up
if (!DUO && codeIn(location.hash)) { const code = codeIn(location.hash); let n = 0; const t = setInterval(() => { if (state.mode === 'title' && bootDrawn) { clearInterval(t); together({ code }); } else if (++n > 400) clearInterval(t); }, 150); }
window.addEventListener('hashchange', () => { const c = codeIn(location.hash); if (c && !DUO) location.reload(); }); // (a link pasted over a game that is open)
$('chaseBtn').addEventListener('click', () => { Audio.click(); Audio.init(); loadScene('chase'); lockMouse(); });
$('cityBtn').addEventListener('click', () => { Audio.click(); enterCity(); });
$('swordBtn').addEventListener('click', () => { Audio.init(); Audio.click(); const p = swordDuel(); startBattle(p.battle, p.opts); lockMouse(); });
$('helpBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openHelp('title'); });
$('tellBtn').addEventListener('click', () => { Audio.init(); Audio.click(); tellUs(); });
// the Bot Lab is a page of its own (beside/lab/), in the test room's build only; its Back to the game comes back here
if (import.meta.env.VITE_TRY) $('labBtn').addEventListener('click', () => { location.href = 'beside/lab/lab.html'; }); else $('labBtn').remove();
$('restartBtn').addEventListener('click', () => { Audio.click(); sure($('restartBtn'), restartOnSpot); });
$('pauseHelp').addEventListener('click', () => { Audio.click(); openHelp('pause'); });
// the microphone's question, for the watch: here and never in a fight. Shown while the browser has still to be asked
function pauseWatch() { $('pauseNotes').hidden = !hasNotes(); $('pauseHear').hidden = true; if (worn() && tellOn() && !state.watching && canRecord()) hearing().then(may => { $('pauseHear').hidden = may !== 'prompt'; }); }
$('pauseHear').addEventListener('click', () => { Audio.click(); askToHear().then(pauseWatch); }); $('pauseNotes').addEventListener('click', () => { Audio.click(); openNotes(); });
$('pauseReplay').addEventListener('click', () => { Audio.click(); resumeGame(false); lkQuick(); });
$('pauseTell').addEventListener('click', () => { Audio.click(); tellUs(); });
$('helpClose').addEventListener('click', () => { Audio.click(); closeHelp(); });
$('newsBtn').disabled = !BESIDE; $('newsBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openNews(); });
$('flyBtn').addEventListener('click', () => { Audio.init(); flyIn(); }); // the ghost's key as a button: into the battle behind the title (a phone has no key)
$('creditsBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openCredits(); }); $('creditsClose').addEventListener('click', () => { Audio.click(); closeCredits(); });
// Extras opens under its row the way Training does; one group open at a time, so the column stays on the screen
const UPRIGHT = matchMedia('(max-width:640px) and (orientation:portrait)');
const INLINE = matchMedia('(min-width:760px) and (min-height:1050px)');
function subMenu(btn, sub, other, otherSub) { $(btn).addEventListener('click', () => { Audio.init(); Audio.click(); const col = $('title').querySelector('.title-col'), y0 = $(btn).getBoundingClientRect().top;
  const rows = [...$(btn).parentElement.children], tops = new Map(rows.filter(e => !e.hidden).map(e => [e, e.getBoundingClientRect().top]));
  const open = $(sub).hidden; $(sub).hidden = !open; $(btn).setAttribute('aria-expanded', open); if (open) { $(otherSub).hidden = true; $(other).setAttribute('aria-expanded', 'false'); $(sub).querySelector('button').focus({ preventScroll: true }); }
  $('title').classList.toggle('subopen', !$(sub).hidden || !$(otherSub).hidden);
  // the menu stands on the screen's foot there, so what opens pushes the rest up: it slides from where it was, so the row under the thumb is seen to move
  const dy = y0 - $(btn).getBoundingClientRect().top; if (UPRIGHT.matches && dy && SET.motion && !matchMedia('(prefers-reduced-motion:reduce)').matches) col.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.7,.2,1)' });
  // on a desk the group opens under its row: the rows under it glide down to make room (or back up), and its own rows come in one after another
  if (INLINE.matches && SET.motion && !matchMedia('(prefers-reduced-motion:reduce)').matches) { const ease = 'cubic-bezier(.2,.7,.2,1)';
    for (const [e, t] of tops) { const d = t - e.getBoundingClientRect().top; if (d && !e.hidden) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 260, easing: ease }); }
    if (open) [...$(sub).children].forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: 30 + i * 35, easing: ease, fill: 'backwards' })); } }); }
$('newsClose').addEventListener('click', () => { Audio.click(); closeNews(); });
$('newsAll').addEventListener('click', () => { Audio.click(); openNews(true); });
$('getClose').addEventListener('click', () => { Audio.click(); closeGet(); }); $('getLink').addEventListener('click', () => Audio.click());
// the board everybody on this server shares (board.js)
let boardFrom = 'title'; // the screen the Board gives back: the title, or the one Tell us came from
const board = initBoard({ close: () => { const to = boardFrom; boardFrom = 'title'; state.mode = to; showOnly(to); if (to === 'title') $('boardBtn').focus({ preventScroll: true }); else if (to === 'settings') SHARE.open(); }, sound: () => Audio.click(), useSetup: s => takeShare(s) }); boardHere().then(on => { $('boardBtn').hidden = !on; SHARE.has(on); if (on) everyonesNow(); if (on) { boardLink(); addEventListener('hashchange', boardLink); } });
// a link that ends in #board opens it at once, and one that ends in #board/<a note's id> opens that note (the note's Copy link)
let boardWait = 0; function boardLink() { const m = NOTE_LINK.exec(location.hash); if (!m) return; clearInterval(boardWait); let n = 0; boardWait = setInterval(() => { const up = state.mode === 'board'; if (!up && state.mode !== 'title') { if (++n > 600) clearInterval(boardWait); return; } clearInterval(boardWait); if (!up) $('boardBtn').click(); if (m[1]) board.goTo(m[1]); }, 150); }
$('boardBtn').addEventListener('click', () => { Audio.init(); Audio.click(); state.mode = 'board'; showOnly('board'); board.open(); }); $('boardBack').addEventListener('click', () => { Audio.click(); board.back(); });
function resumeGame(soft) { if (state.mode !== 'pause') return; softLockUntil = soft ? performance.now() + 1500 : 0; togglePause(false); lockMouse(); }
$('resumeBtn').addEventListener('click', () => resumeGame(false));
// Restart and Main menu in a real match (solo or in a room, past 20 s) ask once, in place: the button turns into Sure? for 3 seconds and the next press does it
const realMatch = () => !!world && !state.training && !state.watching && !state.attract && !JUMP && !sbxOn() && world.time > 20;
function sure(btn, run) {
  if (!realMatch()) { run(); return; }
  if (sureBtn === btn) { disarmPause(); run(); return; }
  disarmPause(); sureBtn = btn; btn.dataset.was = btn.textContent; btn.classList.add('sure'); btn.textContent = WORDS.pause.sure; sureT = setTimeout(disarmPause, 3000);
}
$('quitBtn').addEventListener('click', () => { Audio.click(); sure($('quitBtn'), () => { if (JUMP) { JUMP.leave(world); return; } if (state.watching) backToLobby(); else toTitle(); }); });
$('pause').addEventListener('click', e => { if (state.watching && e.target === $('pause')) togglePause(false); });
$('watchFree').addEventListener('click', e => { toggleFree(); e.target.blur(); });
$('watchPlayers').addEventListener('click', e => { toggleWatchList(); e.target.blur(); });
$('watchMenu').addEventListener('click', e => { togglePause(true); e.target.blur(); });
// the training's end leads on to Modes, as it was last left; Play again starts the same battle at once
$('nextBtn').addEventListener('click', () => { Audio.click(); openModes(); });
$('retryBtn').addEventListener('click', () => { Audio.click(); if (DUO) { DUO.again(); return; } if (sbxOn()) { restartOnSpot(); return; } if (state.online) { backToLobby(); return; } if (state.training) { startBattle('train', { practice: state.practice }); lockMouse(); } else if (isArena(state.battle)) { startBattle(state.battle, { side: state.side, ...(state.field || {}), ...(world.botRespawn != null ? { botRespawn: world.botRespawn } : {}), ...(state.nades ? { grenades: true } : {}), ...(state.mines ? { mines: true } : {}) }); lockMouse(); } else { startBattle(state.battle); lockMouse(); } });
$('menuBtn').addEventListener('click', () => { Audio.click(); toTitle(); });
const sideNames = mode => ARENA_SIDES[mode] || [OUR_ARMY.short, 'Condor'];

initModes({ state, getWorld: () => world, startBattle, chosenMap, showOnly, MAGS, magsOf, botsWord, lockMouse, renderPlayLine, renderMatch }); // the Modes screen (modesscreen.js)

let settingsReturn = 'title', settingsTab = 'keys', settingsDev = '', devPicked = '', comboAt = null; // comboAt: the combo to open the page at
// one Settings screen, opened from the title, the pause menu or the multiplayer lobby's pointer (a tab named), and closed back to it.
// It holds nothing a battle is chosen with: the Play tab is the lobby's room and is there only when the lobby opened it; everywhere else the first tab is Keys, open at what is in the player's hands.
// The tuning (its cards and its sets) is the Tune panel's alone (F2 in a battle of your own); a tab named that is gone (feel, presets, hands) opens Keys
function openSettings(from, tab) { settingsReturn = from; $('tryLive').hidden = !liveMay(); settingsDev = ''; $('setTab-play').hidden = from !== 'mp'; renderMatch(); state.mode = 'settings'; disarmReset(); renderKeymap(); renderPadmap(); renderVoice(); syncSettingsUI(); showOnly('settings'); showTab(tab || settingsTab); $('settings').scrollTop = 0; }
// from its button, on a desk: Settings stands under the game itself, which goes on over it (Try it, below), wherever that can be. (__noDock: the browser suites written for the page by itself; tools/e2e-dock.cjs has this one)
function openLive(from) { openSettings(from); if (isTouch || input.pad || window.__noDock || !layoutOn() || !liveMay()) return; LT.dock = true; liveOn(); if (!LT.on) LT.dock = false; }
// Keys, one of its four at a time; none chosen yet, the one in use
function showDev(dev) { const can = isTouch ? ['touch', 'pad', 'combo', 'voice'] : ['key', 'pad', 'voice']; if (!can.includes(dev)) dev = input.pad ? 'pad' : can[0]; KP.close(); PP.close(); SETUP.close(); if (dev === 'combo') { if (settingsDev !== dev) COMBOS.open(comboAt); comboAt = null; } $('resetSettings').hidden = settingsTab === 'keys' && dev === 'combo'; settingsDev = dev; $('settings').dataset.dev = settingsTab === 'keys' ? dev : ''; renderPadmap(); keyListOn = false; keySaid = ''; renderKeymap(); // (a combo may have taken a key since)
  for (const b of $('setDev').children) b.setAttribute('aria-pressed', String(b.dataset.dev === dev)); showRows(); }
// the rows of what is in his hands; on the keyboard's page, a mouse's own only with a mouse, and those of playing without one only then
function showRows() { const without = KL.on ? 'keys' : 'mouse'; for (const e of $('settings').querySelectorAll('.set-pane [data-for]')) e.classList.toggle('devoff', !e.dataset.for.split(' ').includes(settingsDev) || settingsDev === 'key' && !!e.dataset.with && e.dataset.with !== without); }
$('setDev').addEventListener('click', e => { const b = e.target.closest('[data-dev]'); if (!b) return; disarmReset(); showDev(devPicked = b.dataset.dev); Audio.click(); });
function showTab(tab, dev) {
  if (!document.querySelector(`#settings .set-tabs [data-tab="${tab}"]`) || (tab === 'play' && settingsReturn !== 'mp')) tab = 'keys'; settingsTab = tab; showDev(dev || devPicked);
  for (const b of $('settings').querySelectorAll('.set-tabs [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  for (const p of $('settings').querySelectorAll('.set-pane')) p.hidden = p.dataset.tab !== tab;
  if (tab === 'extra') SHARE.open();
  requestAnimationFrame(fitSettings);
}
$('settings').addEventListener('click', e => { const r = e.target.closest('.srow,.info'); for (const o of $('settings').querySelectorAll('.tipon')) if (o !== r) o.classList.remove('tipon'); if (r && r.querySelector('.tip')) r.classList.add('tipon'); });
$('setTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; showTab(b.dataset.tab); Audio.click(); });
/* Settings never scrolls: a page is laid out to the height there is, and one that is still too tall (a small window, a long list of a player's own combos) is drawn a little smaller until it fits.
   Only when that would make it unreadable does the page itself scroll */
const FIT_LEAST = 0.6;
function fitSettings() { const p = $('settings').querySelector('.set-pane:not([hidden])'); if (!p || $('settings').hidden) return; const over = () => p.scrollHeight > p.clientHeight + 1; p.classList.remove('long'); p.style.zoom = '';
  if (!LT.on || LT.dock) { let z = 1; while (over() && z > FIT_LEAST) p.style.zoom = z = Math.round((z - 0.04) * 100) / 100; if (over()) { p.style.zoom = ''; p.classList.add('long'); } } FITS.takeRecords(); }
// (what the line over a drawing says changes under the pointer: the page is fitted again only when it no longer fits)
const FITS = new MutationObserver(l => { const p = $('settings').querySelector('.set-pane:not([hidden])'); if (l.some(m => !m.target.closest('.say') && !(m.attributeName === 'class' && m.target.matches('.srow,.info,.cap,.pb'))) || p && p.scrollHeight > p.clientHeight + 1) fitSettings(); });
FITS.observe($('settings'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-dev'] }); window.addEventListener('resize', fitSettings);
function closeSettings() { KP.close(); PP.close(); disarmReset(); saveSettings(); Audio.applyVolumes(); renderPlayLine();
  const back = settingsReturn; state.mode = back; showOnly(back);
  if (back === 'mp' && !$('mpLobby').hidden) showLobby(); renderPicks(); }
/* Try it (livetry.js): Settings steps down to the foot of the screen and the room is played above it. It is play itself (state.mode 'play'), so a key, a controller, a phone's button and a combo each go the way they always go;
   the player is held where he stands. From the title he is somebody out of the battle behind the menu, which goes on unless you freeze it; from a pause he is you, in a copy, and time stands still */
const LIVE_NOT = ['restart', 'replay', 'ghost', 'inspect', 'film', 'help', 'watch'], KEY_WALK = ['Escape', 'Tab', 'Enter', 'NumpadEnter', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'];
const liveMay = () => !LT.on && !state.online && !net && (settingsReturn === 'title' || settingsReturn === 'pause' && !state.watching && !state.training && !GH.on && !JUMP && !world.sandbox && !PAST.B && !LK.play && (s => !!s && !s.gone && !s.dormant && !s.orb)(mySoldier()));
function liveOn() {
  if (!liveMay()) return; const title = settingsReturn === 'title'; PP.close(); saveSettings(); let s;
  if (title) {
    if (!state.attract || world.result) startTitle(); s = pickModel(world, Math.random()); if (!s) { startTitle(); s = pickModel(world, Math.random()); } if (!s || !standIn(world, s.id)) return; const w = world;
    startBattle(w.battle, { world: w, noIntro: true, again: true }); skipIntro(); state.late = true; LT.on = true;
  } else {
    const was = mySoldier(), c = copyBattle(world, worldOptions(worldConfig(world))); if (!c || !c.soldiers[was.id] || !standIn(c, was.id, true)) return; s = c.soldiers[was.id];
    LT.back = { world, pilot: myPilot, tale: PAST.tale, rec: LK.rec.on, tally: DB.T, q: P.bodyQ.clone(), pitch: P.pitch, tucked: P.tucked, selected: P.selected, touch: $('touch').hidden };
    LT.on = true; world = c; myPilot = 0; PAST.tale = null; LK.rec.on = false; DB.T = makeTally(); state.paused = false; state.mode = 'play'; showOnly(null); $('cross').hidden = false; $('touch').hidden = !isTouch;
  }
  LT.id = s.id; LT.over = false; LT.still = !title; LT.third = true; LT.T = {}; liveClean(); onTakeover(s); document.body.classList.add('live'); document.body.classList.toggle('dock', LT.dock); $('settings').hidden = false; $('liveBar').hidden = false;
  if (LT.dock ? settingsTab === 'play' : settingsTab !== 'keys' && settingsTab !== 'screen') showTab('keys'); else { renderKeyboard(); renderPadmap(); } $('settings').scrollTop = 0; liveBar(); focusGame();
}
// nothing pressed for one battle goes on into the other
function liveClean() { CB.stop(); Object.assign(WL.S, newWall()); MORE.close(); keys.clear(); comboKeys.clear(); releaseTouch(); acc = 0; beams.length = 0; OPS.length = 0; P.charge = null; P.bladeHold = null; P.tucked = false; P.scope = false; P.aimAt = null; P.pendingPush = null; P.pendingOrders.length = 0; P.pendingSlash = P.pendingThrow = P.pendingUse = P.pendingLast = P.pendingNade = false; P.pendingSlot = P.pendingKick = 0; P.nadeBack = null; P.lineAim = P.lineAim2 = null; P.markS = null; }
function liveOff(again = false) {
  if (!LT.on) return; KP.close(); PP.close(); arrangeLive(false); const tab = settingsTab, dev = settingsDev, from = settingsReturn, B = LT.back; LT.on = false; LT.back = null; liveClean(); document.body.classList.remove('live'); $('liveBar').hidden = true; if (camera.view && camera.view.enabled) camera.clearViewOffset(); for (const id of AIM_MARKS) $(id).style.translate = '';
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
  if (B) { world = B.world; myPilot = B.pilot; PAST.tale = B.tale; LK.rec.on = B.rec; DB.T = B.tally; P.bodyQ.copy(B.q); P.pitch = B.pitch; P.tucked = B.tucked; P.selected = B.selected; state.paused = true; $('touch').hidden = B.touch; feed.innerHTML = ''; $('killfeed').innerHTML = ''; CALLOUTS.reset(); OUTS.reset(); hideCallout(); renderToons(); }
  else { const w = world; standOut(w, LT.id); startBattle(w.battle, { attract: true, world: w }); battleScreenOff(); }
  document.body.classList.remove('dock'); openSettings(from, tab); showDev(dev); if (LT.dock && !again) { LT.dock = false; closeSettings(); } // (opened over the game: Done is the way back to where he was, with no page between)
}
// the panels moved about on the game itself: Settings steps out of the picture and leaves the layout's own bar
function arrangeLive(on) { if (LT.arr === on) return; LT.arr = on; document.body.classList.toggle('arranging', on); if (on) { KP.close(); if (camera.view && camera.view.enabled) camera.clearViewOffset(); for (const id of AIM_MARKS) $(id).style.translate = ''; try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { } hudWas = $('hud').hidden; $('hud').hidden = false; HUDED.open(); $('hudedit').hidden = false; renderHudEdit(); } else { HUDED.close(); $('hudedit').hidden = true; } }
const LT_BOOTS = 0.96; // (how steeply down from the camera's arm his boots are: the tangent)
function liveFrame(dt) {
  const s = mySoldier(); if (LT.over || world.result || !s || s.gone || s.dormant) { const tab = settingsTab, dev = settingsDev; liveOff(true); liveOn(); showTab(tab, dev); return; } // (his battle is over: somebody out of the next)
  OPS.push(...tend(world, s, LT.T, dt)); const h = isTouch || LT.arr ? 0 : $('settings').offsetHeight; if (!h) return;
  // the middle of the picture is the middle of what the dock leaves, and he is drawn smaller, to be seen down to his boots; what stands at the aim goes with it
  const W = innerWidth, H1 = innerHeight, mid = (H1 - h) / 2, far = Math.max(1, Math.min(2.6, LT_BOOTS / Math.tan(camera.fov * Math.PI / 360) * H1 / 2 / mid)), k = 1 + (far - 1) * (TP.on ? thirdEase(TP.T.k) : 0); camera.setViewOffset(W, H1, W * (1 - k) / 2, H1 / 2 - k * mid, W * k, H1 * k); for (const id of AIM_MARKS) $(id).style.translate = `0 ${(mid - H1 / 2).toFixed(1)}px`;
}
function liveBar() { const W = WORDS.set.live; $('liveStill').setAttribute('aria-pressed', String(LT.still)); $('liveView').setAttribute('aria-pressed', String(thirdOn())); txt($('liveSay'), isTouch || input.pad || KL.on ? '' : document.pointerLockElement ? W.locked : W.mouse); saySay(); }
$('tryLive').addEventListener('click', () => { Audio.init(); Audio.click(); liveOn(); }); $('liveDone').addEventListener('click', () => { Audio.click(); liveOff(); }); $('liveView').addEventListener('click', () => thirdSwitch());
$('liveStill').addEventListener('click', () => { LT.still = !LT.still; OPS.push({ op: 'still', on: LT.still }); Audio.click(); liveBar(); });
$('settings').addEventListener('change', e => { if (LT.on && e.target.type === 'range') e.target.blur(); }); // (a slider let go gives the keys back to him)
// the pointers: what a battle is set up with now (the room, the arms, the bots), one tap from where it is set. The multiplayer lobby's (it names a tab) opens the lobby's room in Settings
// The title's is about what Play starts: a card that fixes its room and arms (the Hull) shows those, and no room when the card is named for it
function renderPicks() { const S = WORDS.set;
  for (const b of document.querySelectorAll('.pick')) { const arms = SET.arms;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>`
    + (b.dataset.only === 'bots' ? `<span>${esc(S.bots)}: ${esc(botsWord())}</span>` : `<span>${esc(MAPS[chosenMap()] || '')}</span><span>${esc(LOADOUTS[arms] ? LOADOUTS[arms].name : '')}</span><span>${esc(S.bots)}: ${esc(botsWord())}</span>`); } }
document.addEventListener('click', e => { const b = e.target.closest('.pick'); if (!b) return; const from = screens.find(n => !$(n).hidden); if (!from) return; Audio.init(); Audio.click(); if (b.dataset.tab) openSettings(from, b.dataset.tab); else openModes(); });
function syncSettingsUI() {
  renderHudPick(); applyHud(); keysOn();
  $('sSens').value = SET.sens; $('sSensV').textContent = SET.sens.toFixed(1); $('sPadLook').value = SET.padLook; $('sPadLookV').textContent = SET.padLook.toFixed(1); $('sTurn').value = SET.turnSpeed; $('sTurnV').textContent = SET.turnSpeed; $('sTouchSens').value = SET.touchSens; $('sTouchSensV').textContent = SET.touchSens.toFixed(1); $('sAimReach').value = SET.aimReach; $('sAimReachV').textContent = SET.aimReach === 0 ? WORDS.set.share.off : `${SET.aimReach}°`; $('sAimHold').value = SET.aimHold; $('sAimHoldV').textContent = `${SET.aimHold}%`; syncOwnAimAssist(); $('sFov').value = SET.fov; $('sFovV').textContent = SET.fov; $('sMusic').value = SET.music; $('sMusicV').textContent = SET.music; $('sPolice').value = SET.police; $('sPoliceV').textContent = SET.police; $('sSfx').value = SET.sfx; $('sSfxV').textContent = SET.sfx;
  for (const [id, key] of SEGS) for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.v === (key === 'surface' ? +!!SET.surface : SET[key])));
  $('teaserBtn').hidden = !teaserShown(SET); $('mouseIn').hidden = !SET.lefty; // (which hand has the mouse: asked of a left-hander only)
  for (const b of $('sMapRange').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === (RANGES.includes(SET.mapRange) ? SET.mapRange : 'mid')));
  $('qualityNote').textContent = WORDS.set.qualityTip({ name: QUALITY[GFX.level].name, scale: (QUALITY[GFX.level].scale * GFX.res).toFixed(2), auto: GFX.auto }); for (const b of $('sMute').querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.v === (Audio.muted ? 1 : 0)));
}
/* the battle screen's layout (hudlayout.js): a ready one or the player's own, for a screen wide enough to have a choice. Arranged over the real screen, from Settings */
const layoutOn = () => !isTouch && innerWidth > 640, applyHud = () => { if (!layoutOn() && state.mode === 'hudedit') closeHudEdit(); applyLayout(SET.hud, layoutOn(), !!SET.lefty); };
const HUDED = makeEditor({ get: () => SET.hud, set: v => { SET.hud = v; saveSettings(); }, names: WORDS.set.hud.panels, changed: renderHudEdit }); let hudWas = false;
// a ready layout as a small picture of the screen: each panel it shows, where it stands (PLACES, or the corner the preset hangs it from) and at its size; its name stays for a screen reader and the pointer's title
function layoutPic(id) { const P = placesOf({ preset: id }), r = [];
  for (const [k, [x, y, w, h]] of Object.entries(PLACES)) { const p = P[k] || {}; if (p.off) continue; const s = p.s || 1, W = w * s, H = h * s, X = p.ax != null ? p.ax * (1 - W) : x, Y = p.ay != null ? p.ay * (1 - H) : y;
    r.push(`<rect x="${(2 + X * 36).toFixed(1)}" y="${(2 + Y * 20).toFixed(1)}" width="${Math.max(1.5, W * 36).toFixed(1)}" height="${Math.max(1.5, H * 20).toFixed(1)}"/>`); }
  return `<svg class="lay" viewBox="0 0 40 24" aria-hidden="true"><rect class="fr" x=".75" y=".75" width="38.5" height="22.5" rx="2"/>${r.join('')}</svg>`; }
function renderHudPick() { const v = cleanLayout(SET.hud), S = WORDS.set.hud, html = PRESET_IDS.map(id => `<button data-v="${id}" title="${esc(S.presets[id])}" aria-pressed="${!v.own && v.preset === id}">${layoutPic(id)}<span class="vh">${esc(S.presets[id])}</span></button>`).join('') + (v.own ? `<button data-v="own" aria-pressed="true">${esc(S.own)}</button>` : '');
  for (const id of ['sHud', 'hudPresets']) if ($(id).dataset.t !== html) { $(id).dataset.t = html; $(id).innerHTML = html; } }
function renderHudEdit() { renderHudPick(); const id = HUDED.lit, S = WORDS.set.hud; $('hudLit').hidden = !id; if (!id) return; txt($('hudName'), S.panels[id]); txt($('hudSize'), `${Math.round(HUDED.sizeOf(id) * 100)}%`); txt($('hudHide'), HUDED.isOff(id) ? S.show : S.hide); }
function pickHud(e) { const b = e.target.closest('button'); if (!b || b.dataset.v === 'own') return; Audio.click(); HUDED.preset(b.dataset.v); renderHudPick(); }
function openHudEdit() { if (!layoutOn()) return; hudWas = $('hud').hidden; $('hud').hidden = false; $('hud').classList.remove('dim'); state.mode = 'hudedit'; showOnly('hudedit'); HUDED.open(); renderHudEdit(); $('hudDone').focus({ preventScroll: true }); }
// (openSettings shows its own screen, which closes the editor and gives the battle screen back: showOnly)
function closeHudEdit() { if (LT.on) arrangeLive(false); else openSettings(settingsReturn, 'keys'); }
$('sHud').addEventListener('click', pickHud); $('hudPresets').addEventListener('click', pickHud); $('hudArrange').addEventListener('click', () => { Audio.click(); if (LT.on) arrangeLive(true); else openHudEdit(); }); $('hudDone').addEventListener('click', () => { Audio.click(); closeHudEdit(); });
$('hudLess').addEventListener('click', () => HUDED.size(-SIZE.step)); $('hudMore').addEventListener('click', () => HUDED.size(SIZE.step)); $('hudHide').addEventListener('click', () => HUDED.hide());
window.addEventListener('resize', applyHud); applyHud();
/* the phone's buttons where the player wants them (touchkeys.js), over the battle screen itself. Classic only: the other two looks keep their buttons in the fan */
function keysOn() { const c = TL.look === 'classic'; $('tkeysOpen').hidden = !c; if (isTouch) $('sTouchSens').closest('.srow').hidden = c; /* (Look is the other two's; Aim is Classic's, which they too fall back to, watching and in the lessons) */ if (isTouch) applyKeys(SET.touchKeys, TL.on === 'classic'); renderLayouts(); }
// the choices, each a small picture of itself, and the large one of what is on now
const PH = '<rect x="1" y="1" width="62" height="34" rx="7" class="ph"/>', dots = l => l.map(q => `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${Math.max(1.8, q.r).toFixed(1)}" ${q.id === 'stick' ? 'class="st"' : q.c ? `style="fill:${q.c}"` : ''}/>`).join('');
// (a layout with no places of its own is the standard one, in the player's colours)
const MADE = Object.entries({ stick: [12, 26, 6], tTuck: [22, 29], tLineL: [29, 29], tLineR: [41, 29], tStow: [41, 21], tPush: [48, 29], tFire: [55, 27], tBlade: [48, 20], tGrab: [55, 18], tUse: [41, 13], tThrow: [22, 13], tPause: [57, 6] }), madePic = v => dots(MADE.map(([id, [x, y, r = 3]]) => ({ id, x, y, r, c: KEY_COLOURS[lookOf(v, id).c] || '' })));
// (a console's layout is known by its four faces: drawn large, with what is on them. Every button of it as a dot made the three look the same; the large picture beside them has every button)
function facesPic(kind) { const L = presetOf(kind, 390).look; return '<circle cx="13" cy="24" r="6.5" class="st"/>' + [['tPush', 46, 27.4], ['tReload', 54.6, 18.8], ['tTuck', 37.4, 18.8], ['tNade', 46, 10.2]].map(([id, x, y]) => { const c = KEY_COLOURS[L[id].c]; return `<circle cx="${x}" cy="${y}" r="5.4" style="fill:${c};fill-opacity:.2;stroke:${c};stroke-width:1"/>` + `<g transform="translate(${x - 3.3} ${y - 3.3}) scale(.275)" style="fill:none;stroke:${c};stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round">${iconSvg(L[id].g).replace(/<\/?svg[^>]*>/g, '').replace(/<(path|circle) /g, '<$1 style="fill:none;stroke:inherit;stroke-width:inherit" ')}</g>`; }).join(''); }
const LAYPICS = { a: '<circle cx="12" cy="26" r="6" class="st"/><circle cx="52" cy="25" r="6.5"/><rect x="38" y="15" width="7" height="4" rx="2"/>', ...Object.fromEntries(KEY_PRESETS.slice(1).map(k => [k, facesPic(k)])), b: '<circle cx="12" cy="26" r="6" class="st ghost"/><circle cx="46" cy="18" r="2.5"/><circle cx="46" cy="18" r="6" class="ring"/><path d="M22 31h20" class="line"/>' };
function renderLayouts() { if (!isTouch || state.mode !== 'settings') return; applyLook(); const S = WORDS.set.keys, L = ownLayouts(SET.touchKeys, SET.touchMine), on = TL.look === 'classic' ? L.on : TL.look, focus = $('sTouchLook').contains(document.activeElement) && document.activeElement.dataset.v;
  const html = [...L.own.map(o => o.v), ...KEY_PRESETS, 'a', 'b'].map(k => { const n = L.own.findIndex(o => o.v === k), mine = n >= 0 ? L.own[n].keys : null, l = mine ? smallPic(mine) : null; return `<button data-v="${k}" role="radio" aria-checked="${k === on}"><svg viewBox="0 0 64 36" aria-hidden="true">${PH}${l ? dots(l) : LAYPICS[k] || madePic(mine)}</svg><b>${esc(mine ? n ? `${S.presets.mine} ${n + 1}` : S.presets.mine : S.presets[k] || WORDS.touchLook.names[k])}</b></button>`; }).join('');
  if ($('sTouchLook').dataset.t !== html) { $('sTouchLook').dataset.t = html; $('sTouchLook').innerHTML = html; const b = focus && $('sTouchLook').querySelector('[aria-checked="true"]'); if (b) b.focus({ preventScroll: true }); } if (TL.look !== 'classic' || TL.on !== 'classic') { $('tkeysOpen').hidden = true; return; }
  const W = innerWidth, H = innerHeight, pic = keysNow(SET.touchKeys).map(q => { const c = q.c || '#7e8c96', r = q.w / 2, x = q.left + r, y = q.top + r, i = r * 1.1; return `<g opacity="${q.o}">${q.sh === 'square' || q.sh === 'soft' ? `<rect x="${q.left}" y="${q.top}" width="${q.w}" height="${q.w}" rx="${q.sh === 'soft' ? r * 0.6 : 4}"` : q.sh === 'hex' ? `<polygon points="${[[-1, 0], [-0.5, -0.92], [0.5, -0.92], [1, 0], [0.5, 0.92], [-0.5, 0.92]].map(([a, b]) => `${x + a * r},${y + b * r}`).join(' ')}"` : `<circle cx="${x}" cy="${y}" r="${r}"`} fill="${q.c || '#1c2126'}" fill-opacity="${q.c ? 0.42 : 0.9}" stroke="${c}" stroke-width="3"/>${q.id === 'stick' ? `<circle cx="${x}" cy="${y}" r="${r * 0.4}" fill="#4f9fd8"/>` : iconSvg(q.icon).replace('<svg ', `<svg x="${x - i / 2}" y="${y - i / 2}" width="${i}" height="${i}" color="#e8eef2" `)}</g>`; }).join('');
  $('tkeysPic').innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="aspect-ratio:${W}/${H}" aria-hidden="true">${pic}</svg>`; $('tkeysOpen').classList.toggle('up', H > W); }
const KEYED = makeKeysEditor({ pad: $('touchedit'), get: () => SET.touchKeys, set: v => { const c = cleanKeys(v); SET.touchKeys = c.wide || c.tall || c.groups.length || Object.keys(c.look).length ? c : null; }, save: saveSettings, changed: renderKeysEdit }); KEYED.set = v => { const c = cleanKeys(v); SET.touchKeys = c.wide || c.tall || c.groups.length || Object.keys(c.look).length ? c : null; }; let touchWas = true;
// combos, for whatever is in the player's hands (combopage.js)
const takeTouch = v => { const c = cleanKeys(v); SET.touchKeys = c.wide || c.tall || c.groups.length || Object.keys(c.look).length ? c : null; saveSettings(); padDrop(c.groups.map(g => 'c' + g.k)); keysOn(); }; // (keysOn: its button, and More, come and go with it)
const wholeSetup = () => ({ keys: { ...KEY }, kv: KEYS_V, pad: { ...PAD_MAP }, touch: cleanKeys(SET.touchKeys), mine: cleanMine(SET.touchMine), ...(SET.noMouse ? { noMouse: SET.noMouse, turnSpeed: SET.turnSpeed, keyAim: SET.keyAim } : readyNow === LEFT_MOUSE ? { mouseLeft: 1 } : {}) }), putSetup = v => { if (v.keys) { const on = bringKeys(v.keys, v.noMouse || (v.mouseLeft ? LEFT_MOUSE : null), v.own, v.kv ?? 4); SET.noMouse = on === LEFT_MOUSE ? null : on; if (v.hand) [SET.lefty, SET.mouseLeft] = v.hand; else if (on === LEFT_MOUSE) SET.lefty = SET.mouseLeft = 1; else if (!on) SET.mouseLeft = 0; readyNow = isTouch ? null : readyFor(SET); SET.turnSpeed = v.turnSpeed ?? SET.turnSpeed; SET.keyAim = v.keyAim ?? SET.keyAim; saveSettings(); noMouseOn(); syncSettingsUI(); } const T = cleanKeys(v.touch); if (v.pad) takePad(v.pad, T.groups); SET.touchMine = v.mine; takeTouch(T); renderKeymap(); renderPadmap(); renderOrderKeys(); };
const COMBOS = makeComboPage({ box: $('combos'), get: () => SET.touchKeys, set: takeTouch, words: () => ({ ...WORDS.set.combos, orders: WORDS.set.keys.orders }), names: id => WORDS.set.combos.names[id] || WORDS.set.keys.names[id], on: g => [comboKey(g) ? capName(comboKey(g), keyName) : g.key ? chordOf(g.key).map(keyName).join(' + ') : '', padName('c' + g.k)].filter(Boolean), touch: isTouch, click: () => Audio.click(), gone: () => { (PP.open ? PP : KP).back(); },
  roomy: () => TL.look === 'classic', placed: k => { const v = cleanKeys(SET.touchKeys); return !isAway(v[sideOf(innerWidth, innerHeight)], `tG${k}`); }, place: k => { comboAt = k; openKeysEdit(); if (KEYED.isOff(`tG${k}`)) { KEYED.pick(`tG${k}`); KEYED.hide(); } KEYED.pick(`tG${k}`); }, canTry: () => liveMay(), tryIt: () => { liveOn(); } });
const SETUP = makeSetup({ box: $('setupBox'), words: () => WORDS.set.combos, click: () => Audio.click(), code: () => setupCode(wholeSetup()), take: text => { const v = readSetup(text); if (!v) return null; const was = { ...wholeSetup(), own: ownKeys(), hand: [SET.lefty, SET.mouseLeft], turnSpeed: SET.turnSpeed, keyAim: SET.keyAim }; putSetup(v); return () => putSetup(was); } });
// the bar's five pages: what is being changed, of the button taken up or of all of them
const TKT = { size: 'size', shape: 'shape', colour: 'colour', clear: 'clear', symbol: 'symbol' }; let tkTab = 'size';
const tkChoices = () => { const S = WORDS.set.keys, L = KEYED.look(), g = KEYED.lit && KEYED.groups.find(q => q.k === slotOf(KEYED.lit)), own = g ? g.i : KEYED.lit, b = (k, v, on, t, cls = '', st = '') => `<button data-k="${k}" data-v="${v}" aria-pressed="${on}" class="${cls}" ${st} aria-label="${esc(t)}">${cls ? '' : esc(t)}</button>`;
  return tkTab === 'shape' ? KEY_SHAPES.map(v => b('sh', v, L.sh === v, S.shapes[v], `sh ${v}`)).join('') : tkTab === 'colour' ? ['', ...Object.keys(KEY_COLOURS)].map(v => b('c', v, L.c === v, S.colours[v], 'co', v ? `style="--c:${KEY_COLOURS[v]}"` : '')).join('') : tkTab === 'symbol' ? KEY_FACES.map(v => b('i', v, L.i === v, S.faces[v])).join('') + (KEYED.lit ? '<hr>' + ['', ...BUTTON_ICONS.filter(v => v !== own)].map(v => `<button data-k="g" data-v="${v}" aria-pressed="${L.g === v}" class="gl" aria-label="${esc(v ? S.tabs.symbol : S.own)}">${iconSvg(v || own)}</button>`).join('') : '') : ''; };
let barAt = '';
function renderKeysEdit() { const id = KEYED.lit, S = WORDS.set.keys, bar = $('touchedit').firstElementChild, z = $('tkSize'), r = KEYED.range(), s = KEYED.size();
  // (the stick has no symbol, and is always round; Pause has its own sign)
  const g = id && slotOf(id) >= 0 && KEYED.groups.find(q => q.k === slotOf(id)), no = id === 'stick' ? ['shape', 'symbol'] : id === 'tPause' ? ['symbol'] : []; if (no.includes(tkTab)) tkTab = 'size';
  const clear = tkTab === 'clear', slider = clear || tkTab === 'size', rr = clear ? { min: 0, max: 1 - SOLID.min } : r, v = clear ? Math.round((1 - KEYED.look().o) * 100) / 100 : s;
  const one = !!id || KEYED.whole; txt($('tkName'), g ? g.n : id ? S.names[id] : S.everyOne); z.min = rr.min; z.max = rr.max; if (+z.value !== v) z.value = v; z.hidden = $('tkPct').hidden = !slider; z.setAttribute('aria-label', S.tabs[tkTab]); txt($('tkPct'), `${Math.round(v * 100)}%`);
  const tabs = Object.keys(TKT).filter(t => !no.includes(t)).map(t => `<button role="tab" data-tab="${t}" aria-selected="${t === tkTab}" >${iconSvg(TKT[t])}<span>${esc(S.tabs[t])}</span></button>`).join(''), pick = tkChoices(); for (const [e, h] of [[$('tkTabs'), tabs], [$('tkPick'), pick]]) if (e.dataset.h !== h) { const x = e.scrollLeft, same = e.dataset.of === tkTab + id; e.dataset.h = h; e.dataset.of = tkTab + id; e.innerHTML = h; e.scrollLeft = same ? x : 0; } $('tkPick').hidden = !pick;
  $('tkHide').disabled = !!id && ALWAYS.includes(id); txt($('tkHide'), id ? KEYED.isOff(id) ? S.show : S.hide : KEYED.anyOff ? S.showAll : S.hideAll); $('tkUndo').disabled = $('tkUndo0').disabled = !KEYED.canUndo; $('tkReset').disabled = !KEYED.own; $('tkTry').hidden = settingsReturn !== 'pause';
  // the bar gives way to a button being dragged. Anything else, it stands at the end of the screen where it covers the fewest buttons, and never the one taken up; one left under it is reached by moving it (tkBar, there only then)
  bar.classList.toggle('one', one); bar.classList.toggle('away', KEYED.dragging); if (KEYED.dragging) { barAt = ''; return; } if (!KEYED.on) return; const now = `${id}${one}${innerWidth}x${innerHeight}`; if (one && now === barAt) return; barAt = now; /* (with nothing taken up every change is looked at: Undo may have put one under it) */ $('tkBar').hidden = true;
  const under = low => { bar.classList.toggle('low', low); const a = bar.getBoundingClientRect(); return KEYED.ids.reduce((n, k) => { const b = KEYED.rect(k); return b.width && b.left < a.right && b.left + b.width > a.left && b.top < a.bottom && b.top + b.height > a.top ? n + (k === id ? 100 : 1) : n; }, 0); };
  const foot = under(true), head = under(false), low = foot < head; bar.classList.toggle('low', low); $('tkBar').hidden = one || !(low ? foot : head); }
function openKeysEdit() { if (!isTouch) return; applyLook(); touchWas = $('touch').hidden; state.mode = 'touchedit'; showOnly('touchedit'); $('touch').hidden = false; KEYED.open(); }
function closeKeysEdit() { openSettings(settingsReturn, 'keys'); }
$('tkeysOpen').addEventListener('click', () => { Audio.click(); openKeysEdit(); });
$('tkDone').addEventListener('click', () => { Audio.click(); closeKeysEdit(); });
// straight back into the battle it was opened over, to feel them
$('tkTry').addEventListener('click', () => { Audio.click(); closeKeysEdit(); if (liveMay()) liveOn(); else { closeSettings(); $('resumeBtn').click(); } });
$('tkAllOn').addEventListener('click', () => { Audio.click(); KEYED.pickAll(); }); $('tkBack').addEventListener('click', () => { Audio.click(); KEYED.drop(); });
$('tkBar').addEventListener('click', () => { Audio.click(); $('touchedit').firstElementChild.classList.toggle('low'); });
$('tkTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Audio.click(); tkTab = b.dataset.tab; renderKeysEdit(); });
$('tkPick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Audio.click(); KEYED.dress(b.dataset.k, b.dataset.v); });
$('tkGroupsOpen').addEventListener('click', () => { Audio.click(); openSettings(settingsReturn, 'keys'); showDev(devPicked = 'combo'); });
for (const [id, k, own] of [['tkUndo0', 'undo', 1], ['tkAllOn', 'all', 1], ['tkGroupsOpen', 'groups', 1], ['tkSwap', 'swap', 1], ['tkReset', 'reset', 1], ['tkBar', 'bar', 1], ['tkTry', 'try', 1], ['tkUndo', 'undo'], ['tkBack', 'back']]) { $(id).innerHTML = iconSvg(k) + (own ? `<span>${esc(WORDS.set.keys[k])}</span>` : ''); if (!own) $(id).setAttribute('aria-label', WORDS.set.keys[k]); }
$('tkSize').addEventListener('input', e => { if (tkTab === 'clear') KEYED.dress('o', 1 - e.target.value, true); else KEYED.resize(+e.target.value); }); $('tkSize').addEventListener('change', () => { KEYED.done(); });
$('tkHide').addEventListener('click', () => { Audio.click(); if (KEYED.lit) KEYED.hide(); else KEYED.putAll(!KEYED.anyOff); });
for (const [id, act] of [['tkSwap', 'swap'], ['tkUndo0', 'undo'], ['tkUndo', 'undo'], ['tkReset', 'reset']]) $(id).addEventListener('click', () => { Audio.click(); KEYED[act](); });
window.addEventListener('resize', () => { keysOn(); KEYED.redraw(); }); keysOn();
function applyChosenQuality() { GFX.auto = SET.quality < 0; GFX.lowStreak = GFX.highStreak = 0; GFX.before = 0; GFX.moot = false; applyQuality(SET.quality < 0 ? AUTO_START : SET.quality, 'settings'); }
// the rows shown (Motion is SET.motion, the motion-sickness switch). Callouts, auto-catch, trim, the roll keys and the real swing are no longer shown: each keeps what is stored (or its default)
const SEGS = [['sInvert', 'invert'], ['sKeyAim', 'keyAim'], ['sAutoGrab', 'autoCatch'], ['sLefty', 'lefty'], ['sStickSwap', 'stickSwap'], ['sMouseLeft', 'mouseLeft'], ['sDiff', 'diff'], ['sQuality', 'quality'], ['sComic', 'comic'], ['sRobot', 'robot'], ['sSigns', 'signs'], ['sShotLines', 'shotLines'], ['sThird', 'third'], ['sSurface', 'surface'], ['sPreview', 'preview'], ['sHints', 'hints'], ['sMusicOn', 'musicOn'], ['sMapTurn', 'mapTurn'], ['sOrdersOpen', 'ordersOpen'], ['sWatch', 'watchOn'], ['sJourney', 'journey'], ['sTeaser', 'teaser']];
$('sSens').addEventListener('input', e => { SET.sens = +e.target.value; $('sSensV').textContent = SET.sens.toFixed(1); });
$('sTurn').addEventListener('input', e => { SET.turnSpeed = +e.target.value; $('sTurnV').textContent = SET.turnSpeed; });
const syncOwnAimAssist = () => { if (world && world.own && !state.online) world.aimAssist = SET.aimReach > 0 ? cleanAimAssist({ reach: SET.aimReach, hold: SET.aimHold }) : null; };
$('sAimReach').addEventListener('input', e => { SET.aimReach = +e.target.value; $('sAimReachV').textContent = SET.aimReach === 0 ? WORDS.set.share.off : `${SET.aimReach}°`; saveSettings(); syncOwnAimAssist(); });
$('sAimHold').addEventListener('input', e => { SET.aimHold = +e.target.value; $('sAimHoldV').textContent = `${SET.aimHold}%`; saveSettings(); syncOwnAimAssist(); });
$('sPadLook').addEventListener('input', e => { SET.padLook = +e.target.value; $('sPadLookV').textContent = SET.padLook.toFixed(1); });
$('sTouchSens').addEventListener('input', e => { SET.touchSens = +e.target.value; $('sTouchSensV').textContent = SET.touchSens.toFixed(1); });
$('sFov').addEventListener('input', e => { SET.fov = +e.target.value; $('sFovV').textContent = SET.fov; camera.fov = fitFov(); camera.updateProjectionMatrix(); });
$('sMusic').addEventListener('input', e => { SET.music = +e.target.value; $('sMusicV').textContent = SET.music; Audio.applyVolumes(); });
$('sPolice').addEventListener('input', e => { SET.police = +e.target.value; $('sPoliceV').textContent = SET.police; }); $('sPolice').addEventListener('change', () => Audio.siren(0.5));
$('sSfx').addEventListener('input', e => { SET.sfx = +e.target.value; $('sSfxV').textContent = SET.sfx; Audio.applyVolumes(); Audio.click(); });
$('sJourney').addEventListener('click', () => store.set('journeyChosen', true)); // the player's own choice from now on, whatever the browser's Do Not Track says
$('sMapRange').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; SET.mapRange = b.dataset.v; saveSettings(); syncSettingsUI(); Audio.click(); });
for (const [id, key] of SEGS) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; SET[key] = +b.dataset.v; if (key === 'musicOn') Audio.applyVolumes(); if (key === 'quality') applyChosenQuality(); if (key === 'comic') composer.setComic(!!SET.comic); if (key === 'third' && LT.on) { LT.third = !!SET.third; liveBar(); } if (key === 'swing') renderKeymap(); if (key === 'diff') renderPicks(); if (key === 'lefty' || key === 'mouseLeft') { keySaid = ''; readyKeys(); } syncSettingsUI(); if (key === 'lefty' && SET.lefty) $('mouseIn').scrollIntoView({ block: 'center' }); /* (the question that follows, in sight on a short window too) */ Audio.click(); });
/* Settings > Keys, Voice: the switch (turning it on is the one place the browser asks for the microphone, and fetches the model the first time), what it is doing,
   and a field for each order's words (saved as the keys are; empty gives the order's name back) */
const orderWords = () => settleWords(store.get('voiceWords', {}), WORDS.set.voice.orders);
function voiceText(v) {
  const S = WORDS.set.voice, MB = n => (n / 1048576).toFixed(0);
  return v.state === 'getting' ? S.getting({ mb: MB(v.got), of: v.total ? MB(v.total) : '?' }) : v.state === 'starting' ? S.starting : v.state === 'ready' ? S.ready : v.state === 'nomic' ? S.noMic : v.state === 'missing' ? S.missing : v.state === 'failed' ? S.failed : '';
}
function voiceSays(v) {
  const S = WORDS.set.voice, el = $('voiceState'), t = voiceText(v);
  // turned on by the talk key: what it is doing shows in play too, until it is ready or fails
  if (TALK.asked && t) { flashStatus(t); if (v.state !== 'getting' && v.state !== 'starting') TALK.asked = false; }
  el.hidden = !t; el.textContent = t; el.dataset.s = v.state;
  for (const b of $('sVoice').querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.v === (SET.voice ? 1 : 0)));
  for (const b of $('sVoiceBy').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === voiceBy()));
  $('voiceTip').textContent = say(voiceBy() === 'own' ? S.tipOwn : S.tip); $('tSay').hidden = !(isTouch && SET.voice);
  if (state.mode === 'settings' && settingsTab === 'keys') renderKeymap();
}
VOICE.onState = voiceSays;
function renderVoice() {
  const w = orderWords(), S = WORDS.set.voice, box = $('voiceWords');
  box.innerHTML = `<h3>${esc(S.words)}</h3>` + ORDER_KINDS.map(k => `<div class="srow"><label for="vw-${k}">${esc(S.orders[k])}</label><input type="text" id="vw-${k}" data-order="${k}" maxlength="40" spellcheck="false" autocomplete="off" value="${esc(w[k])}"></div>`).join('');
  voiceSays(VOICE);
}
$('sVoice').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !BESIDE) return; Audio.click(); const on = +b.dataset.v;
  // On again over a failure (no microphone, no model, no network) tries again; the setting itself stays on through one, and the next visit tries too
  if (on === (SET.voice ? 1 : 0) && !(on && ['nomic', 'missing', 'failed'].includes(VOICE.state))) return; SET.voice = on; saveSettings(); renderKeymap();
  if (on && voiceBy() === 'vosk') voiceOn(orderWords()); else { voiceOff(); dictateClose(); } voiceSays(VOICE); });
$('sVoiceBy').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b || b.dataset.v === SET.voiceBy) return; Audio.click(); SET.voiceBy = b.dataset.v; saveSettings();
  if (SET.voice && voiceBy() === 'vosk') voiceOn(orderWords()); else voiceOff(); voiceSays(VOICE); });
$('voiceWords').addEventListener('input', e => { const f = e.target.closest('input[data-order]'); if (!f) return; const saved = store.get('voiceWords', {}); saved[f.dataset.order] = plainWords(f.value); store.set('voiceWords', saved); voiceWords(orderWords()); });
// a field left empty shows the order's name again, the words it now answers to
$('voiceWords').addEventListener('change', e => { const f = e.target.closest('input[data-order]'); if (f) f.value = orderWords()[f.dataset.order]; });
renderVoice();
// on at the last visit: ready again with no question asked, the model from the cache. If that fails (the microphone no longer allowed, no network) it says so in Settings and stays on, to try again
if (SET.voice && voiceBy() === 'vosk') voiceOn(orderWords(), { ask: false });
$('settingsBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openSettings('title'); });
$('pauseSettings').addEventListener('click', () => { Audio.click(); openSettings('pause'); });
$('settingsClose').addEventListener('click', () => { Audio.click(); closeSettings(); });
$('sMute').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (+b.dataset.v !== (Audio.muted ? 1 : 0)) toggleMute(); syncSettingsUI(); Audio.click(); });
/* Reset to defaults: two clicks rather than a browser dialog, which would block input. Everything it changes takes effect here, not at the next reload */
let resetTimer = 0;
function disarmReset() { clearTimeout(resetTimer); resetTimer = 0; const b = $('resetSettings'); b.textContent = WORDS.set.reset; b.classList.remove('armed'); }
// what each tab's Reset puts back: the settings its own controls show (SEGS, the sliders and the pickers in that pane); Keys, those of the one of its four on show
const RESETS = () => [...SEGS, ['sSens', 'sens'], ['sPadLook', 'padLook'], ['sTurn', 'turnSpeed'], ['sAimReach', 'aimReach'], ['sAimHold', 'aimHold'], ['sTouchSens', 'touchSens'], ['sFov', 'fov'], ['sMusic', 'music'], ['sSfx', 'sfx'], ['sPolice', 'police'], ['sTouchLook', 'touchLook'], ['tkeysOpen', 'touchKeys'], ['sHud', 'hud'], ['sMapRange', 'mapRange'], ['sVoice', 'voice'], ['sVoiceBy', 'voiceBy']];
function resetTab(tab) {
  const keys = RESETS().filter(([id]) => $(id) && $(id).closest('.set-pane')?.dataset.tab === tab && !$(id).closest('.devoff')).map(([, k]) => k);
  if (tab === 'play' || (!keys.length && tab !== 'keys')) return resetToDefaults();
  const wasMap = chosenMap(); if (keys.includes('touchKeys')) keepGroups(() => resetSome(keys)); else resetSome(keys);
  if (tab === 'keys' && settingsDev === 'key') { plainKeys(); } else if (keys.includes('lefty')) readyKeys();
  if (tab === 'keys' && settingsDev === 'pad') { PP.close(); setPad('standard'); }
  if (tab === 'keys' && settingsDev === 'voice') { store.set('voiceWords', {}); if (!SET.voice) voiceOff(); renderVoice(); }
  if (tab === 'sound' && Audio.muted) toggleMute();
  if (keys.includes('touchLook')) { TL.look = SET.touchLook; tlookShow(); keysOn(); }
  composer.setComic(!!SET.comic); setGfxUpgrade(!!SET.gfxUpgrade); setGfxMaterials(!!SET.gfxMaterials);
  Audio.applyVolumes(); applyChosenQuality(); camera.fov = fitFov(); camera.updateProjectionMatrix();
  if (chosenMap() !== wasMap && settingsReturn === 'title') startTitle();
  renderKeymap(); renderPadmap(); renderOrderKeys(); renderPlayLine(); syncSettingsUI();
}
// the player's groups of commands are work, not a setting: a reset puts the buttons back and leaves them (they are deleted on their own page)
// (an own layout that was on goes with it; the others stay)
const keepGroups = reset => { const { groups: g, slot } = cleanKeys(SET.touchKeys), kept = cleanMine(SET.touchMine); reset(); SET.touchMine = kept.filter((_, k) => k !== slot); if (g.length) SET.touchKeys = cleanKeys({ groups: g }); saveSettings(); keysOn(); };
function resetToDefaults() {
  const wasMap = chosenMap(); keepGroups(resetSettings); TL.look = SET.touchLook; keysOn(); plainKeys(); setPad('standard'); renderPadmap(); store.set('voiceWords', {}); voiceOff(); renderVoice();
  if (Audio.muted) toggleMute();
  composer.setComic(!!SET.comic); setGfxUpgrade(!!SET.gfxUpgrade); setGfxMaterials(!!SET.gfxMaterials);
  Audio.applyVolumes(); applyChosenQuality(); camera.fov = fitFov(); camera.updateProjectionMatrix();
  // the room behind the title menu follows the setting; a battle under the pause menu keeps its room
  if (chosenMap() !== wasMap && settingsReturn === 'title') startTitle();
  renderKeymap(); renderOrderKeys(); renderMatch(); renderMpBodies(); renderPlayLine(); syncSettingsUI();
}
/* Your settings, shared (sharepage.js, src/net/share.js). A card puts on what it lists and nothing else; its keys only for who plays with the kind of keyboard they were made for, and then as a whole map */
function settingsTaken() {
  readyNow = isTouch ? null : readyFor(SET); SET.motion = 1; SET.gfxUpgrade = 1; SET.gfxMaterials = 1; noMouseOn(); saveSettings(); TL.look = SET.touchLook; tlookShow(); keysOn(); composer.setComic(!!SET.comic); setGfxUpgrade(true); setGfxMaterials(true);
  Audio.applyVolumes(); camera.fov = fitFov(); camera.updateProjectionMatrix(); renderKeymap(); renderPadmap(); renderOrderKeys(); renderMatch(); renderPicks(); renderPlayLine(); syncSettingsUI();
}
const copyOf = v => v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v, sharedNow = () => Object.fromEntries(Object.keys(SHARED).map(k => [k, copyOf(SET[k])]));
const shareNow = (defaults, keyDefaults) => shareOf({ name: store.get('netName', '') || '', game: __APP_VERSION__, set: SET, defaults, keys: KEY, keyDefaults }) || cleanShare({ holdThat: 'settings', settings: {} });
function takeShare(share) {
  const v = cleanShare(share), was = sharedNow(), back = keepKeys(), before = readyFor(SET); Object.assign(SET, copyOf(v.settings)); const now = readyFor(SET);
  if (now !== before) playKeys(now); if (v.keys && now === readyFor(v.settings)) bringKeys({ ...mapOf(now), ...v.keys }, now); settingsTaken();
  return () => { Object.assign(SET, was); back(); settingsTaken(); };
}
const SHARE = makeSharePage({ box: $('shareBox'), mine: () => shareNow(baseSettings(), readyNow ? mapOf(readyNow) : plainMap()), all: () => shareNow(SET_DEFAULTS, mapOf(readyNow)), take: takeShare, sound: () => Audio.click(),
  heard: s => { if (takeEveryone(s)) { followKeys(); settingsTaken(); } }, goTo: id => { if (LT.on) { liveOff(true); LT.dock = false; } boardFrom = 'settings'; saveSettings(); state.mode = 'board'; showOnly('board'); board.goTo(id); } });
// everyone's default as the host has it now: put on at once at the title, and after a battle or a menu that is open, the next time the page is
function everyonesNow() { askEveryone().then(o => { if (!o) return; if (state.mode !== 'title') store.set('everyone', o.setup); else if (takeEveryone(o.setup)) { followKeys(); settingsTaken(); } }); } // (asked where there is a Board: the default is kept beside it)
// the status page's link (beside/services/status/status.html): Settings at Extras, where the host sees everyone's default. Once the title is up, and once: the address is put back, so a reload is the title
if (location.hash === '#settings') { let n = 0; const t = setInterval(() => { if (state.mode === 'title' && bootDrawn) { clearInterval(t); history.replaceState(null, '', location.pathname + location.search); openSettings('title', 'extra'); } else if (++n > 200) clearInterval(t); }, 150); }
// the Penthouse (src/sim/penthouse.js) is opened by its address alone, `#penthouse`, in place of the title: no button, list or word of the page leads to it yet. The address stays, so a reload is at home again
if (!DUO && location.hash === HOME_LINK) { document.body.classList.add('homeward'); let n = 0; const t = setInterval(() => { if (state.mode === 'title' && bootDrawn) { clearInterval(t); document.body.classList.remove('homeward'); loadScene('penthouse'); } else if (++n > 400) { clearInterval(t); document.body.classList.remove('homeward'); } }, 50); }
/* a teaser in the menu (teaser.js): the hat opens its film at once, with sound and full screen; closed, the hat goes until Settings brings it back.
   The game's own sound is held down under the film and given back after */
{ let hushed = false;
  const TZ = teaserPlayer({ box: $('teaser'), video: $('teaserFilm'), close: $('teaserClose'), onEnd: () => {
    teaserWatched(SET); saveSettings(); syncSettingsUI(); if (hushed) { Audio.toggleMute(); hushed = false; }
    if (state.mode === 'title' && !$('title').hidden) $('startBtn').focus({ preventScroll: true }); } });
  $('teaserBtn').addEventListener('click', () => { if (!Audio.muted) { Audio.toggleMute(); hushed = true; } TZ.play(); });
  $('teaserBtn').hidden = !teaserShown(SET); }
$('resetSettings').addEventListener('click', e => { Audio.click(); if (!resetTimer) { e.target.textContent = WORDS.set.resetSure; e.target.classList.add('armed'); resetTimer = setTimeout(disarmReset, 4000); return; } disarmReset(); resetTab(settingsTab); });
$('introcard').addEventListener('click', skipIntro);
/* the room a multiplayer lobby makes (one .match block in Settings, reached only from the lobby's pointer). It writes the same stored settings
   the Modes screen writes */
const LOBBY_TEAM_MAX = () => 40;
function renderMatch() {
  document.body.dataset.arms = SET.arms;
  const seg = (id, opts, cur) => `<div class="seg wrap" data-k="${id}">${Object.entries(opts).map(([v, n]) => `<button data-v="${v}" aria-pressed="${v === cur}">${n}</button>`).join('')}</div>`;
  const side = (i, n) => `<div class="stepper" data-side="${i}"><span>${n}</span><button data-d="-1" aria-label="Fewer">−</button><b>${SET.teams[i] ?? WORDS.set.auto}</b><button data-d="1" aria-label="More">+</button></div>`;
  const S = WORDS.set, ico = c => `<i class="si ${c}"></i>`;
  // your own loadout: under Arms when it is Mixed
  const picks = picksFor(SET.arms);
  for (const el of document.querySelectorAll('.match')) el.innerHTML =
    `<div class="srow"><label>${ico('room')}<span>${S.room}</span></label>${seg('map', MAPS, chosenMap())}</div>` +
    `<div class="srow"><label>${ico('arms')}<span>${S.arms}</span></label>${seg('arms', Object.fromEntries(Object.entries(LOADOUTS).map(([k, l]) => [k, l.name])), SET.arms)}</div>` +
    (picks ? `<div class="srow" tabindex="0"><label>${ico('arms')}<span>${S.myArms}</span></label>${seg('myArms', Object.fromEntries(picks), myPick(SET))}<span class="tip">${S.myArmsTip}</span></div>` : '') +
    `<div class="srow"><label>${ico('ropes')}<span>${S.ropes}</span></label>${seg('lines', S.ropesOpts, Object.hasOwn(S.ropesOpts, SET.lines) ? SET.lines : 'on')}</div>` +
    `<div class="srow"><label>${ico('teams')}<span>${S.teams}</span></label><div class="steppers">${side(0, S.yours)}${side(1, S.theirs)}</div></div>`;
  renderPicks();
}
document.addEventListener('click', e => {
  const m = e.target.closest('.match'); if (!m) return; const b = e.target.closest('button'); if (!b) return; Audio.click();
  const seg = b.closest('[data-k]'), st = b.closest('.stepper');
  if (st) { const i = +st.dataset.side, d = +b.dataset.d, cur = SET.teams[i]; SET.teams[i] = cur == null ? (d > 0 ? 8 : null) : cur + d < 1 ? null : Math.min(LOBBY_TEAM_MAX(), cur + d); }
  else if (seg && seg.dataset.k === 'map') SET.map = b.dataset.v;
  else if (seg && seg.dataset.k === 'arms') SET.arms = b.dataset.v;
  else if (seg && seg.dataset.k === 'myArms') SET.myArms = b.dataset.v;
  else if (seg && seg.dataset.k === 'lines') SET.lines = b.dataset.v;
  saveSettings(); renderMatch();
});
renderMatch();
$('gameVersion').textContent = `v${__APP_VERSION__}`;
// the desktop app says when a newer version is waiting (desktop/preload.cjs); in a browser there is nobody to ask
// The note is the app's state in words (updatenote.js), and nothing is fetched until the player presses Update: the press shows "Fetching" at once, before the app's next message
let updateWas = null;
function showUpdate(u) {
  updateWas = u || null; const s = updateNote(updateWas), box = document.querySelector('#title #updateBox'), note = document.querySelector('#title #updateNote'), btn = document.querySelector('#title #updateBtn');
  // a screen reader is told each state once, not every percent of a fetch
  note.setAttribute('aria-live', s.busy && box.classList.contains('busy') ? 'off' : 'polite');
  note.textContent = s.text; btn.textContent = s.button || ''; box.classList.toggle('busy', s.busy);
  box.hidden = note.hidden = s.hidden; btn.hidden = !s.button;
}
document.querySelector('#title #updateBtn').addEventListener('click', () => {
  const d = window.holdthatDesktop, was = updateWas; if (!was) return;
  Audio.init(); Audio.click(); showUpdate({ version: was.version, state: 'fetching' });
  // the app answers the press with what it did: its state now. One that fetched nothing (or no app at all) puts the note back, so "Fetching" never stays with nothing behind it
  if (d && d.getUpdate) Promise.resolve().then(() => d.getUpdate()).then(u => { if (u !== undefined) showUpdate(u); }, () => { if (updateState(updateWas) === 'fetching') showUpdate({ version: was.version, state: 'failed' }); });
  else showUpdate(was);
});
if (window.holdthatDesktop) { window.holdthatDesktop.onUpdate(showUpdate); window.holdthatDesktop.update().then(showUpdate, () => { }); }
// the game's name is written in words.js: the wordmark's two parts, the mark beside it (logo.js) and the page's title
$('titleName').innerHTML = WORDS.title.name.map((p, i) => `<span class="n${i}">${esc(p)}</span>`).join('&nbsp;'); document.title = WORDS.title.name.join(' ');
$('logoMark').innerHTML = LOGO_MARK; // the title's words and mark are in. It is shown, and its menu rises (style.css `#title.ready`), with the first picture of the battle behind it (titleUp, from the first frame drawn): a slow load is never a menu without its logo that then jumps, nor a menu over a black screen that the room then pops into

/* the key card (Help): every key as it is bound right now, for the device in hand, in two or three words each. From the title and from the pause it is a screen
   with a Back button; in a battle its key puts it over the play, which goes on: nothing is paused, no key is taken, and the same key or Esc puts it away */
let helpReturn = 'title', helpDownT = 0; const CARD_HOLD = 400; // ms: the key held longer than this was a look, and letting go closes the card
const cardUp = () => state.mode === 'play' && helpReturn === 'play' && !$('help').hidden;
function renderHelp() {
  // what this battle has, or from the title what the menus are set to: a row for a thing that is not there is left out
  const title = helpReturn === 'title', arms = title ? (picksFor(SET.arms) ? myPick(SET) : SET.arms) : armsOf(world, me() && me().soldier), carries = (LOADOUTS[arms] || LOADOUTS[DEFAULT_ARMS]).carries, grav = !title && gravOn();
  $('helpKeys').innerHTML = keyCard({ tell: tellOn(), watch: worn(), voice: !!SET.voice && (voiceBy() === 'own' || VOICE.state === 'ready'), ropes: title ? SET.lines !== 'off' : world.lines !== false, gun: carries.some(w => w !== 'blade'), blade: carries.includes('blade'), swap: carries.length > 1, nade: carries.includes('grenade'), scope: carries.includes('m24'),
    own: title || !state.online, online: !title && !!state.online, squads: !grav, grav, slots: SLOTS.map((k, i) => carries.includes(k) ? i + 1 : 0).filter(Boolean), crate: title || hasCrates(world), mg: title ? MSEL.mode === 'hull' || chosenMap() === 'hull' : !!(world.guns && world.guns.length), mines: title ? minesOpt(MSEL.mode, SET.mines) === true : !!world.minesOn });
  const live = helpReturn === 'play'; $('help').classList.toggle('live', live); $('helpClose').hidden = live; $('helpShut').innerHTML = live ? say(WORDS.help.shut) : '';
}
function openHelp(from) {
  if (from === 'play') { if (state.mode !== 'play' || state.paused) return; helpReturn = from; helpDownT = performance.now(); renderHelp(); $('help').hidden = false; return; }
  helpReturn = from; renderHelp(); state.mode = 'help'; showOnly('help');
}
// What's new: the latest three versions of news.js, opened from the version on the title and closed the way Help is; Every version lists them all, back to the first
function openNews(all = false) {
  const list = $('newsList'); list.textContent = ''; $('newsAll').hidden = all; $('news').querySelector('.eyebrow').textContent = all ? WORDS.news.eyebrowAll : WORDS.news.eyebrow;
  for (const n of all ? NEWS : NEWS.slice(0, 3)) {
    const h = document.createElement('h3'), ul = document.createElement('ul'); h.textContent = `v${n.v} · ${n.date}`; ul.className = 'flow';
    for (const t of n.items) { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); }
    const row = document.createElement('div'), get = getButton(n.v, openGet); row.className = 'news-v'; row.append(h); if (get) row.append(get); list.append(row, ul);
  }
  state.mode = 'news'; showOnly('news'); $('news').scrollTop = 0;
}
function closeNews() { state.mode = 'title'; showOnly('title'); }
// a version's download and how to install it (getpanel.js), over What's new; closing it is back in the list where it was, on the button that was pressed
const GET = { from: null, top: 0 };
function openGet(v, from) { Audio.click(); GET.from = from; GET.top = $('news').scrollTop; drawGet(v); state.mode = 'get'; showOnly('get'); $('get').scrollTop = 0; ($('getDesk').hidden ? $('getClose') : $('getLink')).focus({ preventScroll: true }); }
function closeGet() { state.mode = 'news'; showOnly('news'); if (GET.from) GET.from.focus({ preventScroll: true }); $('news').scrollTop = GET.top; }
// Credits: opened from the strip under the menu, closed the way What's new is; its lists come from credits.js
function openCredits() {
  const L = creditLists(WORDS), fill = (id, rows) => { const dl = $(id); dl.textContent = ''; for (const r of rows) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = r.who; dd.textContent = r.what; if (r.href) { const a = document.createElement('a'); a.href = r.href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = WORDS.credits.licences; dd.append(' ', a); } dl.append(dt, dd); } };
  // the contributors are rows, all alike: a picture (or the initial), the name (a link to their page where they have one) over what they gave; what the game is built with is a list of names, each with its licence
  const ul = $('creditsPeople'); ul.textContent = ''; for (const r of L.people) { const li = document.createElement('li'), txt = document.createElement('div'), b = document.createElement('b'), sp = document.createElement('span');
    let face; if (r.pic) { face = document.createElement('img'); face.src = r.pic; face.alt = ''; face.width = face.height = 44; } else { face = document.createElement('i'); face.textContent = r.initial; face.setAttribute('aria-hidden', 'true'); } face.className = 'face';
    if (r.page) { const a = document.createElement('a'); a.href = r.page; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.who; b.append(a); } else b.textContent = r.who;
    sp.textContent = r.what; txt.append(b, sp); li.append(face, txt); ul.append(li); }
  fill('creditsBuilt', L.built); state.mode = 'credits'; showOnly('credits'); $('credits').scrollTop = 0;
}
function closeCredits() { state.mode = 'title'; showOnly('title'); $('creditsBtn').focus({ preventScroll: true }); }
function closeHelp() { if (helpReturn === 'play') { $('help').hidden = true; helpReturn = 'title'; } else if (helpReturn === 'title') { state.mode = 'title'; showOnly('title'); } else { state.mode = 'pause'; showOnly('pause'); } }

// the words on the page that name a key: a phone reads its buttons, and a pad in a phone's hand its own
function settingWords() { for (const e of document.querySelectorAll('[data-words]')) e.textContent = say(WORDS.settings[e.dataset.words], {}, isTouch ? form() : 'key'); for (const e of document.querySelectorAll('[data-w="set.watchTip"]')) e.textContent = WORDS.set.watchTip; }

/* rebinding keys, in Settings */
let keyListOn = false; // every action and its key, shown in the place of the drawn keyboard
let keySaid = ''; // the key the line over the drawing speaks of
// the title's own list of controls follows the keymap, a saved one from the first frame
function renderTitleKeys() { for (const k of $('title').querySelectorAll('kbd[data-k]')) k.textContent = keyName(KEY[k.dataset.k]); }
renderTitleKeys();
function renderKeymap() {
  renderTitleKeys(); settingWords(); renderKeyboard(); renderKeyFrom(); showRows();
  $('keymap').innerHTML = keyActs().map(([group, list], g) => `<h3>${group}</h3>${list.map(([id, label]) => `<div class="srow g${g}" tabindex="0"><label>${actIcon(id)}${esc(keyLabel(id) || label)}</label><button class="keybtn${KEY[id] && comboAlone(KEY[id]) ? ' taken' : ''}" data-act="${id}">${esc(keyName(KEY[id]))}</button><span class="tip">${label}</span></div>`).join('')}`).join('');
}
// the mouse, or the ready keyboard he plays on without one. A key of it moved is his: a button beside says so, and puts the ready one back
function renderKeyFrom() { const now = KL.on ? SET.noMouse : ''; for (const b of $('keyFrom').querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', String(b.dataset.v === now)); $('keyBack').hidden = !KL.on || keyboardOf() === now; }
$('keyFrom').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const back = b.id === 'keyBack', lit = $('keyFrom').querySelector('[data-v][aria-pressed="true"]'); Audio.click(); if (b === lit) return; // (the lit one pressed again must not lose the keys he moved)
  KP.close(); keySaid = ''; setNoMouse(back ? SET.noMouse : b.dataset.v || null); if (back && lit) lit.focus({ preventScroll: true }); });
// what is on a key or a controller's button, for the drawings (keydraw.js): a combo that begins on it alone, else its action
const keyActs = () => actionsFor(!!SET.voice, KL.on), FIXED_SAYS = { Escape: () => ({ icon: 'pause', name: WORDS.set.draw.out, group: 3, fixed: true }), F5: () => tellOn() ? { icon: 'talk', name: WORDS.set.draw.tell, group: 3, fixed: true } : null };
function aboutKey(code) {
  { const f = FIXED_SAYS[code] && FIXED_SAYS[code](); if (f) return f; } if (FIXED_KEYS.includes(code)) return null; const c = comboAlone(code); if (c) return { icon: c.i, name: c.n, combo: true, k: c.k };
  const acts = keyActs(), at = id => acts.findIndex(([, l]) => l.some(([i]) => i === id)), on = actionsOn(code).filter(id => at(id) >= 0); if (!on.length) return null; const W = WORDS.set.draw, name = i => keyLabel(i) || i;
  // a few on one key: together, or the one whose moment it is. What only a dead man or a ghost does with it is said after the rest
  const late = on.filter(i => OVER.includes((DOES[i] || [])[1])), now = on.filter(i => !late.includes(i)), said = partsOf(now).map(l => l.map(name).join(W.orElse)).join(' + ') || name(now[0] || on[0]), id = on[0];
  return { id, ids: on, icon: id, name: late.length && now.length ? W.onceOut({ a: late.map(name).join(', '), b: said }) : on.length > 1 ? said : name(id), group: at(id), more: Math.max(0, on.filter(i => !isExtra(i)).length - 1) };
}
// what every way of pressing a button does, for the controller's drawing: a line each
const stepPics = g => '<span class="mini">' + g.c.map(c => iconSvg(stepIcon(c))).join('') + '</span>', padIds = id => isCombo(id) ? allCombos().find(g => g.k === comboSlot(id)) : null, padLabel = id => { const g = padIds(id); return g ? g.n : keyLabel(id) || id; };
const padRows = i => i === 9 ? [{ icon: 'pause', name: WORDS.set.draw.out, group: 3 }] : rowsOf(PAD_MAP, i).map(([p, ids]) => { const s = splitPlace(p), W = WORDS.set.padKeys, g = padIds(ids[0]), at = padActions(true).findIndex(([, l]) => l.includes(ids[0]));
  return { how: s.held != null ? padButtonName(s.held) + ' +' : s.how === 'h' ? W.hold : s.how === 'd' ? W.twice : '', icon: g ? iconSvg(g.i) : ids[0], combo: !!g, steps: g ? stepPics(g) : '', name: ids.map(padLabel).join(', '), group: at < 0 ? 3 : at }; });
const drawSay = (el, a, on, tail = '') => { el.innerHTML = a ? `${on ? `<kbd>${esc(on)}</kbd>` : ''}${actIcon(a.icon)}<b>${esc(a.name)}</b>${tail ? `<span>${esc(tail)}</span>` : ''}` : `${on ? `<kbd>${esc(on)}</kbd>` : ''}<span>${esc(tail)}</span>`; };
function saySay() { const W = WORDS.set.draw, el = $('keySay');
  if (keySaid) { const a = aboutKey(keySaid); drawSay(el, a, capName(keySaid, keyName), a ? a.combo ? W.combo : a.fixed ? W.stays : '' : FIXED_KEYS.includes(keySaid) ? W.browser : W.nothing); } else drawSay(el, null, '', LT.on ? W.live : W.idle); }
function renderKeyboard() { if (isTouch) return; $('settings').classList.toggle('list', keyListOn); $('keyList').setAttribute('aria-pressed', String(keyListOn)); const sel = KP.code, W = KL.on ? WORDS.set.noMouse.off : WORDS.set.draw.mouse; $('keyboard').innerHTML = keyboardHtml({ about: aboutKey, pairs: code => modOf(code) ? '' : MODS.filter(m => { const c = chord(m, code); return comboAlone(c) || actionsOn(c).length; }).map(m => m[0]).join(''), keyName, sel, mouse: KL.on ? null : [{ icon: 'tFire' }, { icon: 'tKick' }, { icon: 'tBlade' }] }, keyActs().flatMap(([, l]) => l.map(([id]) => KEY[id])).filter(c => c && !splitChord(c).mod)); $('keyboard').classList.toggle('mleft', readyNow === LEFT_MOUSE); $('keyboard').querySelector('.ms').title = W; saySay(); }
const keyShown = code => { keySaid = code; saySay(); };
const capOf = e => { const b = e.target.closest('[data-code]'); return b && b.dataset.code; };
$('keyboard').addEventListener('click', e => {
  const code = capOf(e); if (!code) return; Audio.click(); const a = aboutKey(code); keyShown(code);
  if (FIXED_KEYS.includes(code) || a && a.fixed) KP.close(); else if (KP.code === code && !KP.listening) KP.close(); else { KP.show(code); if (input.pad) { const b = KP.box.querySelector('button'); if (b) b.focus(); } }
});
$('keyboard').addEventListener('mouseover', e => { const code = capOf(e); if (code && aboutKey(code)) keyShown(code); });
// a key or a mouse's button down goes down on the drawing too, whether it plays or not
{ const press = (q, d) => { for (const el of $('keyboard').querySelectorAll(q)) el.classList.toggle('down', d); }, seen = () => settingsDev === 'key' && (state.mode === 'settings' || LT.on), code = e => `[data-code="${String(e.raw || e.code).replace(/[^A-Za-z0-9]/g, '')}"]`;
  window.addEventListener('keydown', e => { if (LT.on && !isTouch && !e.repeat && settingsTab === 'keys' && settingsDev === 'pad' && !PP.open && e.code !== 'Escape') showDev('key'); if (!seen() || e.repeat) return; press(code(e), true); if (LT.on && !typing(e)) keyShown(e.raw ? e.code : pressed(e, k => !!comboAlone(k))); }, true); window.addEventListener('keyup', e => press(code(e), false), true); window.addEventListener('blur', () => press('.down', false));
  window.addEventListener('mousedown', e => { if (seen()) press(`[data-mouse="${e.button | 0}"]`, true); }, true); window.addEventListener('mouseup', e => press(`[data-mouse="${e.button | 0}"]`, false), true); }
// the controller's: the drawing, and a line beside it for every button. A press on either opens its panel
function renderPadmap() { $('padPic').innerHTML = padHtml({ rows: padRows, padName: padButtonName, sel: PP.at ? splitPlace(PP.at).at : null }); const on = padPreset(); for (const b of $('padFrom').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === on)); PP.stand(); }
$('padPic').addEventListener('click', e => { const b = e.target.closest('[data-at]'); if (!b || b.dataset.at === '9') return; const i = b.dataset.at; Audio.click(); if (PP.open && !PP.listening && splitPlace(PP.at).at === +i) { PP.close(); const l = $('padPic').querySelector(`.pl[data-at="${i}"]`); if (l) l.focus({ preventScroll: true }); } else { PP.show(i); if (input.pad) { const f = PP.box.querySelector('button'); if (f) f.focus(); } } });
$('padFrom').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; PP.close(); setPad(b.dataset.v); renderPadmap(); renderOrderKeys(); Audio.click(); });
// a browser's key (Ctrl, Alt, the system key) is refused with a word, and the button goes on listening for another
/* the panel at a key (keypanel.js): x is an action ({ id }) or a combo ({ k }), and a key may be a pair */
const allCombos = () => cleanKeys(SET.touchKeys).groups, comboKey = g => g.key ? chordOfKeys(chordOf(g.key)) : null, comboAlone = code => code && allCombos().find(g => g.c.length && comboKey(g) === code) || null, keyOfX = x => x.id ? KEY[x.id] : comboKey(allCombos().find(g => g.k === x.k) || {});
const kpNames = l => l.map(i => i.id ? keyLabel(i.id) || i.id : i.n).join(', ');
// who would have to leave a key for x to be on it, and who could stay. A combo's key does the combo and nothing else
function inTheWay(x, code) { const c = comboAlone(code), t = takers(x.id || '', code), all = [...t.leave, ...t.stay].filter(shownAct); return { combo: c && c.k !== x.k ? c : null, leave: x.id ? t.leave.filter(shownAct) : all, stay: x.id ? t.stay.filter(shownAct) : [] }; }
// whether one that leaves can have the key the other left: with who else is on it, unless a press could not tell the two apart
const fitsOn = (id, code, but) => (!comboAlone(code) || comboAlone(code).k === but) && actionsOn(code).every(o => o === id || o === but || !clash(o, id) || DOES[o] && DOES[id] && DOES[o][0] === DOES[id][0] && DOES[o][1] !== DOES[id][1]);
const shownAct = id => keyActs().some(([, l]) => l.some(([i]) => i === id));
const bindCombo = (k, code) => takeTouch(withGroups(SET.touchKeys, G => bindTo(G, k, 'key', code ? keysOfChord(code) : null)));
let kpBack = null; const kpKeep = () => { const back = keepKeys(), t = SET.touchKeys && JSON.parse(JSON.stringify(SET.touchKeys)); kpBack = () => { back(); takeTouch(t); }; };
// the action on a key or a button made the first step of a combo that stands in its place, to go on from; and a ready-made one put there
const newCombo = (c, name, i, key) => { const k = freeSlot(allCombos()); if (k < 0) return null; takeTouch(withGroups(SET.touchKeys, G => { G.push({ k, n: name || WORDS.set.combos.fresh({ n: k + 1 }), i: i || GROUP_ICONS[k % GROUP_ICONS.length], all: 1, c, ...(key ? { key } : {}) }); })); return k; };
const readyOnes = () => { const G = allCombos(); return READY.map((r, i) => ({ i, n: WORDS.set.combos.readyNames[r.n], icon: r.i })).filter(r => !G.some(g => g.n === r.n)); };
// the combo's own page, in a panel while it is open there. One left with nothing in it goes
const comboIn = (k, box) => { const page = $('combos'); if (box) { if (page.parentNode !== box) box.append(page); page.classList.remove('devoff'); if (COMBOS.at !== k || !page.firstChild) COMBOS.open(k); } else { document.querySelector('#settings .set-pane[data-tab=keys]').append(page); COMBOS.open(null); const g = allCombos().find(q => q.k === k); if (g && !g.c.length) takeTouch(withGroups(SET.touchKeys, G => { G.splice(G.findIndex(q => q.k === k), 1); })); showRows(); } };
const KP = makeKeyPanel({ host: $('settings'), words: () => WORDS.set.panel, icon: id => actIcon(id), combIcon: i => iconSvg(i || 'star'), name: c => capName(c, keyName), label: id => keyLabel(id) || id, keyOf: keyOfX, fixed: c => FIXED_KEYS.includes(c) || !!FIXED_SAYS[c] && !!FIXED_SAYS[c](),
  groups: () => actionsFor(BESIDE, KL.on).map(([t, l]) => [t, l.map(([id]) => id)]), on: c => ({ ids: actionsOn(c).filter(shownAct), combo: comboAlone(c) }), combos: allCombos, click: () => Audio.click(), changed: () => renderKeymap(), canGrow: id => !!stepOf(id), ready: readyOnes, steps: k => { const g = allCombos().find(q => q.k === k); return g ? stepPics(g) : ''; }, combo: comboIn,
  grow(id, code) { kpKeep(); const k = newCombo([stepOf(id)], '', null, keysOfChord(code)); if (k != null) setKeys(Object.fromEntries(actionsOn(code).map(a => [a, null]))); renderOrderKeys(); return k; },
  addReady(i, code) { const w = inTheWay({ k: -1 }, code); kpKeep(); const r = READY[i], k = newCombo(r.c, WORDS.set.combos.readyNames[r.n], r.i); if (k == null) return null; if (w.leave.length) setKeys(Object.fromEntries(w.leave.map(a => [a, null]))); bindCombo(k, code); renderOrderKeys(); return k; },
  ask(x, code) { const w = inTheWay(x, code), others = [...w.leave.map(id => ({ id })), ...w.stay.map(id => ({ id })), ...(w.combo ? [w.combo] : [])]; if (!others.length) return null; const from = x.k === -1 ? null : keyOfX(x), go = w.leave.length || w.combo ? [...w.leave.map(id => ({ id })), ...(w.combo ? [w.combo] : [])] : others;
    return { what: kpNames(go), both: !w.leave.length && !w.combo, swap: from && from !== code && !(w.combo && modOf(from)) && go.every(i => !i.id || fitsOn(i.id, from, x.id ?? x.k)) ? from : '' }; },
  put(x, code, how) { kpKeep(); const w = inTheWay(x, code), from = keyOfX(x), only = how !== 'both' && !w.leave.length && !w.combo, out = only ? w.stay : w.leave, map = {}, said = []; if (x.id === 'talk' && !SET.voice) voiceTurn(true);
    for (const id of how === 'both' ? [] : out) { const to = how === 'swap' && from && fitsOn(id, from, x.id ?? x.k) ? from : null; map[id] = to; said.push(WORDS.set.panel.now({ a: keyLabel(id) || id, k: to ? keyName(to) : '' })); }
    if (w.combo && how !== 'both') { const to = how === 'swap' && from && !modOf(from) ? from : null; bindCombo(w.combo.k, to); said.push(WORDS.set.panel.now({ a: w.combo.n, k: to ? keyName(to) : '' })); }
    if (x.id) setKeys({ ...map, [x.id]: code }); else { if (Object.keys(map).length) setKeys(map); bindCombo(x.k, code); } keySaid = splitChord(code).code; renderOrderKeys(); return said.join(' '); },
  off(x) { kpKeep(); if (x.id) setKeys({ [x.id]: null }); else bindCombo(x.k, null); renderOrderKeys(); return WORDS.set.panel.now({ a: x.id ? keyLabel(x.id) || x.id : (allCombos().find(g => g.k === x.k) || {}).n, k: '' }); },
  undo() { if (kpBack) kpBack(); kpBack = null; renderOrderKeys(); },
  fresh(code) { const k = freeSlot(allCombos()); if (k < 0) return null; kpKeep(); takeTouch(withGroups(SET.touchKeys, G => { G.push({ k, n: WORDS.set.combos.fresh({ n: k + 1 }), i: GROUP_ICONS[k % GROUP_ICONS.length], all: 1, c: [], key: keysOfChord(code) }); })); return k; },
  voice: { on: () => !!SET.voice, turn: v => voiceTurn(v), words: id => BESIDE && ORDER_ACTIONS.includes(id) ? orderWords()[id] : null, say: (id, t) => { const saved = store.get('voiceWords', {}); saved[id] = plainWords(t); store.set('voiceWords', saved); voiceWords(orderWords()); renderVoice(); } } });
/* the same panel at a controller's button: pressed, held, pressed twice, or pressed with another held. An action may be on as many as he likes, so putting one here takes it from nowhere; what was here gives way, or stays beside it where the two can share a press (keyshare.js) */
let ppBack = null, ppHeard = null; const ppKeep = () => { const m = PAD_MAP, on = padPreset(), t = SET.touchKeys && JSON.parse(JSON.stringify(SET.touchKeys)); ppBack = () => { takeTouch(t); if (on) setPad(on); else putPad(m); }; }, padX = x => x.id || 'c' + x.k;
const padPut = (place, ids) => { const m = { ...PAD_MAP }; if (ids && ids.length) m[place] = ids; else delete m[place]; putPad(m); };
const PP = makeKeyPanel({ host: $('settings'), id: 'padPanel', words: () => ({ ...WORDS.set.panel, ...WORDS.set.padPanel }), icon: id => actIcon(id), combIcon: i => iconSvg(i || 'star'), name: padPlace, label: padLabel, keyOf: x => padPlaces(PAD_MAP, padX(x))[0] || null, has: (x, p) => (PAD_MAP[p] || []).includes(padX(x)), fixed: () => false,
  C: { mods: () => [['', null], ['h', WORDS.set.padKeys.holds], ['d', WORDS.set.padKeys.twices]], withs: at => [6, 7, 4, 5, 0, 1, 2, 3, 12, 13, 14, 15, 10, 11, 8].filter(i => i !== +at).map(i => [i + '+', padButtonName(i)]), chord: placeOf, split: p => { const s = splitPlace(p); return { mod: s.mod, code: String(s.at) }; }, isMod: () => false, kept: () => false, warn: () => false, spot: at => `#padPic .pl[data-at="${at}"]`, own: '#padPic [data-at]' },
  groups: () => padActions(true), on: p => { const l = PAD_MAP[p] || [], g = l.length ? padIds(l[0]) : null; return { ids: g ? [] : l, combo: g }; }, combos: allCombos, click: () => Audio.click(), changed: () => renderPadmap(), canGrow: id => !!stepOf(id), ready: readyOnes, steps: k => { const g = allCombos().find(q => q.k === k); return g ? stepPics(g) : ''; }, combo: comboIn,
  ask(x, p) { const on = (PAD_MAP[p] || []).filter(id => id !== padX(x)); return x.id && on.length && on.every(id => !isCombo(id) && !clash(id, x.id)) ? { what: on.map(padLabel).join(', '), both: true, swap: '' } : null; },
  put(x, p, how, from) { ppKeep(); const id = padX(x), was = PAD_MAP[p] || []; if (from && from !== p) padPut(from, (PAD_MAP[from] || []).filter(q => q !== id)); padPut(p, how === 'both' ? [...was, id] : [id]); if (id === 'talk' && !SET.voice) voiceTurn(true); renderOrderKeys();
    const lost = how === 'both' ? [] : was.filter(q => q !== id && !padPlaces(PAD_MAP, q).length); return lost.length ? WORDS.set.padPanel.lost({ a: lost.map(padLabel).join(', ') }) : ''; },
  off(x, p) { ppKeep(); const id = padX(x); padPut(p, (PAD_MAP[p] || []).filter(q => q !== id)); renderOrderKeys(); return padPlaces(PAD_MAP, id).length ? '' : WORDS.set.padPanel.lost({ a: padLabel(id) }); },
  undo() { if (ppBack) ppBack(); ppBack = null; renderOrderKeys(); },
  fresh(p) { ppKeep(); const k = newCombo([]); if (k != null) padPut(p, ['c' + k]); return k; }, grow(id, p) { ppKeep(); const k = newCombo([stepOf(id)]); if (k != null) padPut(p, ['c' + k]); renderOrderKeys(); return k; }, addReady(i, p) { ppKeep(); const r = READY[i], k = newCombo(r.c, WORDS.set.combos.readyNames[r.n], r.i); if (k != null) padPut(p, ['c' + k]); renderOrderKeys(); return k; },
  voice: { on: () => !!SET.voice, turn: v => voiceTurn(v), words: () => null, say: () => { } } });
// the button waited for: let go at once it is a press, held it is a hold, and a second one pressed with it is the pair. Start is never one: it is never mind
PP.hear = (i, down) => { const h = ppHeard; if (down) { if (i === 9) { ppHeard = null; PP.take(null); } else if (h && h.i !== i) { ppHeard = null; PP.take(h.i + '+' + i); } else ppHeard = { i, t: performance.now() }; } else if (h && h.i === i) { ppHeard = null; PP.take(i + (performance.now() - h.t > PAD_HOLD * 2000 ? 'h' : '')); } };
// combos that still name a controller's button of their own (until 2026-12-29) are on the map from here on
{ const G = SET.touchKeys && Array.isArray(SET.touchKeys.groups) ? SET.touchKeys.groups : []; if (G.some(g => g && g.pad)) { padFromGroups(G); takeTouch(SET.touchKeys); } }
const voiceTurn = v => { const b = $('sVoice').querySelector(`[data-v="${v ? 1 : 0}"]`); if (b) b.click(); };
function renderOrderKeys() { const up = OL.until > 0, on = ORDER_KEYS(); $('orders').classList.toggle('pick', up);
  [...$('orders').querySelectorAll('button[data-order]')].forEach(b => { const id = b.dataset.order, i = ORDER_ACTIONS.indexOf(id); b.classList.toggle('at', up && OL.at === i); b.querySelector('kbd').textContent = input.pad ? padName(id).replace('D-pad ', '') : up ? keyName(on[i]) : KEY[id] ? keyName(KEY[id]) : ''; });
  // folded, the panel's five keys stand in a row; with Voice orders on, each order also says the words for it
  const w = SET.voice ? orderWords() : null; for (const b of $('orders').querySelectorAll('button[data-order]')) { let q = b.querySelector('q'); if (w && !isTouch) { if (!q) { q = document.createElement('q'); b.append(q); } q.textContent = w[b.dataset.order]; } else if (q) q.remove(); } }
$('keymap').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; const id = b.dataset.act; Audio.click(); KP.show(KEY[id], b, { id }); });
$('keyList').addEventListener('click', () => { keyListOn = !keyListOn; KP.close(); renderKeymap(); Audio.click(); });
$('keysReset').addEventListener('click', () => { KP.close(); plainKeys(); renderKeymap(); renderOrderKeys(); Audio.click(); });
renderOrderKeys();

/* the hint line: what the situation you are in right now lets you do */
const hooked = s => world.soldiers.some(o => o !== s && ((o.line && o.line.body === s) || (o.line2 && o.line2.body === s))); // the mirror has no hookedBy: it asks the ropes
/* held by another suit: a bar that says by whom and the two ways out (it is not a hint: it shows with the hints off), and a band on the edge of the screen
   the one holding is on. From where the holder is, which a mirror has too; the view turns with the pair (heldView), so the band stays on its side */
const _heldV = V3(), _heldI = new THREE.Quaternion();
function updateHeld(s) {
  const by = s.heldBy && !s.full && !state.watching ? s.heldBy : null, bar = $('heldbar'), edge = $('heldedge');
  if (bar.hidden !== !by) bar.hidden = edge.hidden = !by; if (!by) { bar.dataset.k = ''; return; }
  const foe = by.army.side !== s.army.side, k = `${by.id} ${form()} ${foe}`;
  if (bar.dataset.k !== k) { bar.dataset.k = k; $('heldT').textContent = gs(say(WORDS.hud.held.t, { who: label(by) })); $('heldS').innerHTML = say(WORDS.hud.held.s); bar.classList.toggle('friend', !foe); edge.classList.toggle('friend', !foe); }
  _heldV.subVectors(by.rpos || by.pos, camera.position).applyQuaternion(_heldI.copy(camera.quaternion).invert());
  const side = heldSide(_heldV.x, _heldV.y); if (edge.dataset.side !== side) edge.dataset.side = side;
}
function updateHint(s) {
  const h = $('hint'); let t = '';
  // one line at a time: a lesson's prompt and the held bar each say what matters more, so the hint gives way to them
  if (SET.hints && $('prompt').hidden && isActive(s) && !s.drives && s.sits == null) { // (at the wheel his hands do none of it: the car has its own line)
    const reach = !s.contact && world.soldiers.some(o => o !== s && !o.dormant && o.pos.distanceToSquared(s.pos) < BODY_REACH * BODY_REACH);
    const drift = canLetGo(s);
    const a = { contact: !!s.contact, bladeOut: s.hand === 'blade', blade: !!s.blade, claws: !!s.zombie, clip: !!s.stowed, noCut: !!(s.fr.arms || s.carry), trim: !!SET.trim, rope: s.lines > 0 && world.lines !== false && !s.block && !input.touch }, H = WORDS.hints, h = e => say(e, a), sword = swordOut(s) && !a.noCut && !s.line && !s.line2 && !s.heldBy && !s.hold && !s.block && !s.swing && !s.absorb && !s.guard && (!world.gravity || !s.contact || s.contact.n.y >= 0.7); // (sword: both hands could close on it now)
    const gun = gunOf(world, s);
    const hs = !state.online && LK.rec.on ? LK.rec.struck.get(s.id) : null;
    if (hs && hs.full && world.tick - hs.tick < 210 && world.tick - hs.tick > 20) t = KEY.replay && !isExtra('replay') ? h(H.replay) : t; // (a key of its own for it; without one the pause menu has it. You have just put somebody out)
    else if (gun || mountable(world, s)) t = ''; // the machine gun has its own prompt and panel (updateGunHud), on whether or not the hints are
    else if (s.adrift != null) t = ''; // (past the city's edge: nothing is said)
    else if (world.gravity > 0 && !s.heldBy && !s.block && !s.hold && !s.guard) t = wallCue(s) || (sword && (s.contact || twoHands(s)) && world.tick >= s.stunT && h(twoHands(s) ? H.swordTwo : H.swordOne)) || gravHint(s, world.tick < s.stunT, runsHere()); // a room with gravity has its own few moves
    else if (drift) t = h(H.letGo);
    else if (kneesUp(s) && s.contact && !s.heldBy && !s.block) t = h(H.kneesUp);
    else if (s.heldBy) t = ''; // the held bar says it (updateHeld)
    else if (s.block) t = h((s.block.lead ? s.block.lead === s : s.blockLead) ? H.blockLead : H.blockRank);
    else if (s.swing) t = h(H.swing);
    else if (s.absorb) t = h(H.landing);
    else if (s.guard) t = h(H.guard);
    else if (guardHeld() && s.blade && s.hand === 'blade' && !s.fr.arms) t = h(H.knocked);
    else if (s.whip) t = h(H.whipSwing); // with the real swing a cut is as hard as it is moving: the whip promises nothing, and its hint says so
    else if (hooked(s) && s.blade && !s.zombie && !s.fr.arms && !s.carry) t = h(H.hooked);
    else if (sword && twoHands(s)) t = h(H.swordTwo);
    else if (s.line) t = h(H.onRope);
    else if (s.hold) t = h(s.hold.full || s.hold.orb ? H.holdBody : H.clinch);
    else if (armedBody(s, BLADE.pickup * 3, world)) t = h(H.noBlade);
    else if (reach) t = h(H.inReach);
    else if (sword) t = h(H.swordOne);
    else if (!s.contact && s.vel.length() > 1) t = h(H.flying);
    else if (handsFree(s)) t = h(H.handsFree);
    else if (s.contact && !P.charge && s.pos.distanceToSquared(OWN_GATE) < 900 && world.time < 12) t = h(H.charge);
    if (isTouch && !input.pad && s.fr.legs && !drift) t = t.split(' · ').filter(c => !c.includes(kbd('push'))).join(' · '); // the button is dimmed and refuses, off a star: don't send a thumb to it
  }
  t = gs(t); if (h.dataset.t !== t) { h.dataset.t = t; h.innerHTML = t; h.hidden = !t; }
}

initLobby({ me, getWorld: () => world, state, isTouch, jn, startBattle, matchSetup, showOnly, magsOf, arenaScore, computeScore, sideNames, flashStatus, LK, lkCost, closeBattleMenus, friendsNew, toTitle, lkFront, lkReal, renderWatchList }); // the multiplayer lobby (lobby.js)
// installed or not, the game keeps working offline once it has loaded (single player; multiplayer needs the server)
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
let swReload = null;
// a new build took over (sw.js): reload onto it at once on the title or a menu, or as soon as the player gets back to one; a battle, a room or a clip is never cut short
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.addEventListener('message', e => {
  if (!e.data || e.data.t !== 'updated' || swReload) return;
  const calm = () => reloadOk({ mode: state.mode, attract: state.attract, online: state.online, watching: !!state.watching, inRoom: !!(net && net.room), recording: !!CLIP.rec });
  swReload = setInterval(() => { if (calm()) { clearInterval(swReload); location.reload(); } }, 1000);
});
// the page's own server decides whether diagnostics are collected: off unless its operator turned them on
if (location.protocol.startsWith('http')) probeServer(null).then(info => { MP.here ||= info; if (info && info.diagnostics) enableDiagnostics(); });
// (the first title of a visit opens on the showreel; every later one on the ordinary battle. Not under a watch link: that visitor is on the way into somebody's room, and a clip stepped to its start
// behind the Multiplayer screen only kept a slow phone from connecting)
const WATCH_LINK = new URLSearchParams(location.search).get('watch');
TITLE.key = pickKey(); renderPlayLine(); showOnly('title'); const FM_BOOT = !LAB_ASKS && !LINK.code && !WATCH_LINK && fmDue();
if (LAB_ASKS) startBattle(0, { attract: true }); else if (!FM_BOOT) reelBegin(); state.mode = 'title'; bootPaint(); if (FM_BOOT) firstMinuteBegin();
requestAnimationFrame(frame);
// (a clip being filmed is given up when the page is hidden: no pictures are drawn there while the recorder runs on, and the file would hold one picture for as long as the player was away)
window.addEventListener('visibilitychange', () => { Audio.pageShown(); if (document.hidden) releaseTouch(); if (document.hidden && LK.quick && LK.play) lkDone(); if (document.hidden && CLIP.rec && LK.play) { CLIP.cut = true; lkDone(false); } if (document.hidden && state.mode === 'play' && !state.watching && !(DUO && DUO.seat && !DUO.far)) togglePause(true); });
// ?watch=CODE: straight into that room as a watcher. A room that is not there says so on the Multiplayer screen
if (LINK.code) enterByLink();
{ const code = WATCH_LINK; if (code) openMp().then(connectOnce).then(() => { if (net) watchCode(code); }); }

/* ================= debug hook (used by the headless browser tests) ================= */
window.__holdthat = { names: NAMES, extraApps: [], openMenu: m => { if (state.mode !== 'play') MW.on = menuPhone(); wrist.open({ ms: PHONE_MS, ...m }); }, // extraApps: [{ id, label, run, as (whose picture) }], after the Slab's own on its first screen; openMenu: a list on it, { title, items, sel, pick(id) }
  pairTalk: PT, putPad, get watchApps() { return watchApps; }, get padMap() { return PAD_MAP; },
  vmLens: VM_LENS, // the first-person arm's own lens (render.js): .value is (d, at, k, c)
  // Voice orders: its state, and a recording heard as if said into the microphone (samples: -1..1 at rate Hz), the order given as speech gives it
  voice: { get state() { return VOICE.state; }, get live() { return VOICE.live; }, hear: (samples, rate) => hearSamples(samples instanceof Float32Array ? samples : Float32Array.from(samples), rate).then(m => { voiceOrder(m); return m; }),
    // the same said to the watch: what was heard, and the lines it answers with (act false: heard and not done)
    tell: async (samples, rate, act = true) => { spoken(); await hearSamples(Float32Array.from(samples), rate); const c = understand(VOICE.raw, said, orderWords()), f = heardIt(); return { raw: VOICE.raw, order: c && c.order, hit: c && !c.order ? [c.app, c.id, c.v] : null, did: act ? f() : null }; },
    things: () => spoken().map(t => ({ app: t.app, id: t.id, kind: t.kind, names: t.names, on: t.it && t.it.on })), sentences: () => sentences(spoken()), words: () => orderWords() },
  THREE, state, P, FX, SET, GFX, QUALITY, applyQuality, BATTLES, TRAINING, tutorial, DIFF, store, updateNote: showUpdate,
  // world, pilot: the battle's own, not the replay looping behind the end screen
  get world() { return LK.behind ? LK.real : world; }, get ownEyes() { return ownEyes(); }, get player() { const p = this.pilot; return p ? p.soldier : null; }, get pilot() { const w = LK.behind ? LK.real : world; return w && w.pilots[seatWas ?? (LK.behind ? LK.pilot : myPilot)]; }, // seatWas: yours still, while you watch your own battle (spectate)
  input, get fps() { return fps; },
  // playing without a mouse: use(name) puts a ready keyboard on (null: the mouse again), moving: the look keys are turning him
  noMouse: { use: setNoMouse, get on() { return KL.on; }, get name() { return SET.noMouse; }, get moving() { return KL.K.moving; }, get helps() { return KL.on && !!SET.keyAim && KL.at > KL.mouseAt; } },
  startBattle, endBattle, showEnd, skipIntro, look, togglePause, computeScore, tutorialNext, openSettings, closeSettings, showTab, toTitle,
  pickAnchor, canLine, stowHands, pushDown, pushUp, swapWeapon, throwNade, useAction, drawSlot, drawLast, openHelp, closeHelp, openNews, closeNews, board, playerFire, toggleTuck, goLevel, UP, surfaceOn, wallWalk: { get on() { return WL.S.on; }, get had() { return WL.S.had; }, get able() { return wallAbleNow(); }, get keys() { return wallKeys(); }, combo: wallCombo, rekey: wallRekey, view: VW, get viewAble() { return viewAbleNow(); }, get viewKeys() { return wallKeys('xView'); } }, orderFromPlayer, keys, bladeSlash, bladeThrow, openModes, get modesPick() { return { ...MSEL }; }, MODES,
  anim: ANIM,
  get swings() { return SWINGS; }, // what your own blade has done: swings, chains, bites, strong, glances, clashes, won
  get ribbons() { return ribbons; }, // how many ropes the last frame drew
  get watch() { return { ...V, following: V.id }; }, // a watcher's camera, to read back
  // the title's showreel: playing (a clip's world is the one behind the menu), clip (which, -1 for none), clips (their ticks), kind, on, look (the shot the camera is on; null while the ordinary
  // orbit films), tick, ready (the next clip's world has reached its start), jump(n) (clip n at once, to film each on its own; false off the title)
  get reel() { const R = REEL, sh = R.on ? R.shot : null, g = R.rig, id = s => (s ? s.id : null); return { playing: R.on, clip: R.on ? R.i : -1, clips: R.clips.map(c => ({ from: c.from, to: c.to, star: c.star })), kind: sh ? g.kind : null, on: sh ? id(g.on) : null, look: sh ? id(g.look) : null, planned: sh ? sh.kind : null, why: sh ? g.why : null, safe: sh ? g.safe : null, times: R.times, tick: world ? world.tick : 0, ready: !!(R.next && R.next.ready), jump: reelJump }; },
  // tap(fn): fn(world, 0) just before every tick of this page's own world and fn(world, 1) just after it, before its events are drained; null takes it away
  tap(fn) { tap = typeof fn === 'function' ? fn : null; },
  // the third-person camera as it is now: k 0 your own eyes, 1 on its arm; s how far out the arm is; side, up which shoulder; tight: no room
  third: () => ({ on: TP.on, ...TP.T, off: { ...TP.T.off } }),
  // for tools that measure the blade and the film's: onDraw(fn) calls fn(world) each frame after the soldiers are posed and before the picture is drawn (null takes it away); drawnBlade(i, hand) is the blade soldier i was drawn with;
  // C is this page's copy of the rules' constants and sim the rules' own blade helpers, so a tool asks the rules and never copies them. A built page has no /src/ to import, so they are read here
  onDraw(fn) { drawHook = typeof fn === 'function' ? fn : null; }, drawnBlade, unseen: UNSEEN, scene, viewModel, C: SIM_C, sim: { bladePose, bladePoseAt, swordOf, heldSword, hitR },
  // watch a battle of your own with the game's watching camera, and take your seat back. While you watch, your suit gets no command: it is as a watcher has it, no pilot on this page
  spectate: spectateOwn, restart: restartOnSpot,
  // the staged battles, for the tools: load(a scene's id, or a scene) straight into play, scenes (the rules' ids), scene (the one in play), recording() what was played in it (the test room's build only)
  wrist: wristHook, // the watch: face, menu, lost (notes not sent yet), busy, can() it be used now, open(a menu), close(), say(lines), menuFor (what a short press opens)
  sandbox: { load: loadScene, scenes: SCENES.map(s => s.id), recording: sceneRecording, get on() { return sbxOn(); }, get scene() { return SBX.scene ? SBX.scene.id : null; } },
  follow(id) { const s = world && world.soldiers[id]; if (s) follow(s); }, cycleFollow, toggleFree, // the watching camera's own moves
  step(n = 1) { waitOver(); for (let i = 0; i < n; i++) simStep(); }, get jump() { return JUMP; }, get past() { return PAST; }, ghostTime, ops: (...l) => { OPS.push(...l); }, get ghostNow() { return GH; }, get menuBack() { return MB; },
  // the last freeze's replay (lastkill.js): skipReplay() ends the one that is playing (true if one was), watchReplay() plays it from the end screen, saveClip() presses Save the clip;
  // replay reads it: playing, plan (from, hit, to in ticks, seconds, final, the kill, the shots), tick, kind/on/look (the shot the camera is on), snaps and events kept, bytes the snapshots take,
  // cost (ms the record took over n calls, and the worst), canSave (the file type, or null), clip (the file made: size, type, name), note
  // recordReplay(false) stops this battle's record, for a check that measures what keeping it costs
  get noteSend() { return LK.send; }, set noteSend(fn) { LK.send = fn; }, get studio() { return { open: !!LK.studio, held: !!LK.held }; },
  skipReplay: () => lkDone(), watchReplay: () => lkPlay(false), saveClip: clipSave, recordReplay(on) { LK.rec.on = !!on && !!LK.rec.config; },
  get replay() { const P = LK.play, p = LK.plan, g = LK.rig, id = s => (s ? s.id : null); return { playing: !!P && !LK.behind, behind: LK.behind, due: LK.due, on: LK.rec.on, plan: p ? { from: p.from, hit: p.hit, to: p.to, seconds: p.seconds, final: p.final, kill: { ...p.kill }, shots: p.shots.map(s => ({ t0: s.t0, t1: s.t1, kind: s.kind, on: s.on, look: s.look })) } : null, tick: P ? P.t : -1, rate: P ? P.rate : 1, kind: P ? g.kind : null, shotOn: P ? id(g.on) : null, look: P ? id(g.look) : null, why: P ? g.why : null, snaps: LK.rec.count, events: LK.rec.evCount, get bytes() { let n = 0; for (const x of LK.rec.snaps) if (x) n += x.s.byteLength + JSON.stringify({ ...x, s: 0 }).length; return n; }, cost: { ...LK.cost }, canSave: CLIP.type, saving: !!CLIP.rec, clip: LK.clip ? { size: LK.clip.size, type: LK.clip.type, name: LK.clip.name, share: LK.clip.share, blob: LK.clip.blob } : null, note: CLIP.note, caption: $('replay').hidden ? null : $('replayTag').textContent + ' · ' + $('replayLine').textContent }; },
  freezeLegs() { bind(world); return freezePart(mySoldier(), 'legs', null); }, // your legs, frozen as a hit freezes them: for a check that needs them so
  setManual(v) { manual = !!v; if (v) waitOver(); }, // (a tool that takes the clock, or steps it, needs no first press)
  get touchLook() { return TL; }, // the phone's battle screen in force (touchlook.js): look (chosen), on (in force now), act (the one button's), the gesture under way
  subTick(u) { acc = clamp(+u || 0, 0, 0.999) * STEP; }, // with the clock held: draw the next frames `u` of a tick past the last one, as a real frame between two ticks is drawn (the sword lab measures there)
  forceFps(v) { fpsForced = v; }, // the frame rate auto quality judges, for a check on a machine that can't reach it
  freecam(p, t, u) { freecam = p ? { p: V3(...p), t: V3(...t), u: u ? V3(...u) : null } : null; },
  // the filming tools' camera: a shot of shots.js on soldier `id` at `t` seconds, the same path Inspect takes. No kind: the player's own eyes again
  shot(kind, id, t = 0) { if (!kind) { freecam = null; HOOKSHOT.prev = HOOKSHOT.was = null; return null; } const s = world.soldiers[id]; if (!s) return null;
    const c = shotCam(kind, subjectOf(s), { t, center: middle(world.soldiers.filter(m => !m.gone && !m.dormant).map(m => (m.rpos || m.pos).toArray())), look: s.fwd.toArray(), prev: HOOKSHOT.prev, was: HOOKSHOT.was });
    HOOKSHOT.prev = c.p; HOOKSHOT.was = kind; freecam = { p: V3(...c.p), t: V3(...c.t), u: c.up ? V3(...c.up) : null, hide: c.hide ? s : null }; return c; },
  get inspect() { return { on: INS.on, shot: INS.shot, dist: INS.dist, filming: !!INS.rec }; },
  get wakeLock() { return wakeLock; }, get gfxUpgrade() { return gfxUpgradeOn(); }, setGfxUpgrade(on) { const v = setGfxUpgrade(on); saveSettings(); syncSettingsUI(); return v; }, get gfxMaterials() { return gfxMaterialsOn(); }, setGfxMaterials(on) { const v = setGfxMaterials(on); saveSettings(); syncSettingsUI(); return v; }, camera, renderer, composer, beams, fx, Music, Audio, stateHash: () => stateHash(world), get lastShot() { return lastShot; },
};
// the Bot Lab's Jump in, once the first pictures are drawn (a room built before the first picture is drawn compiles its instanced materials wrong): the battle up to its second, you in the body, looking where he looked, and time standing still until you do something
if (import.meta.env.VITE_TRY && LAB_ASKS) import('./jumpin.js').then(({ makeJump }) => { JUMP = makeJump(LAB_ASKS, { words: WORDS.jump, device: () => isTouch ? 'touch' : input.pad ? 'pad' : 'key', playing: () => state.mode === 'play' && !state.paused, looking: () => !!document.pointerLockElement || P.dragLook,
  enter(w) { const s = w.pilots[0].soldier; startBattle(w.battle, { world: w, noIntro: true }); skipIntro(); onTakeover(s); if (isActive(s)) quatFromUpFwdCam(P.bodyQ, s.up, s.aim); if (w.pilots[0].ghost) { const v = LAB_ASKS.view; P.bodyQ.fromArray(v.q); ghostLeave(GH, v.p, [0, 0, 0], true); document.body.classList.add('ghost'); } lockMouse(); } });
  const when = () => { if (bootDrawn && titleFrames >= 2) JUMP.build(); else requestAnimationFrame(when); }; when(); });
// one half of a game for two (duoseat.js): the page round it holds the clock and starts the battle, once the first pictures are drawn
if (DUO) { window.__noDock = true; if (DUO.seat && !DUO.far) MUSIC_HERE.on = false;
  // your own doings ahead of the line, in a battle stepped by another's word (ahead.js): read, the whole battle as it stands there; word, one tick of it; mine, a tick of yours now: its command and number, to be sent; mend, once a picture
  let sure = null, lastMine = null; const AHEAD_API = { read(t) { if (!sure) sure = playScene(SBX.scene); const n = AHEAD ? AHEAD.n : 0; AHEAD = null; readWorld(sure, t); delete sure.ways; /* (not in the text: the other side has forgotten them as well) */ api.read(t); delete world.ways; drainEvents(sure); drainEvents(world); lastMine = null; AHEAD = makeAhead({ n, sure, shown: world, seat: myPilot, go: simStep, mark: placesKept, own: PAGE_KEYS, play: e => { world.events.unshift(...e); handleEvents(); } }); },
    word(cs, n) { AHEAD.word(cs, n); bind(world); }, mend: () => { const m = AHEAD.mend(); bind(world); return m; }, mine() { if (AHEAD.full) return null; bind(world); const c = JSON.parse(JSON.stringify(api.ready() || !lastMine ? buildCommand() : idle(lastMine))); lastMine = c; const n = AHEAD.mine(c); return { n, c }; }, hash() { const h = stateHash(sure); bind(world); return h; }, tick: () => sure.tick, forget() { delete sure.ways; }, state: () => AHEAD };
  const api = { ready: () => state.mode === 'play' && !state.paused && !WAIT.on && !LT.on, paused: () => state.mode !== 'play' && state.mode !== 'intro', ask: buildCommand, step: simStep, at: v => { acc = v; }, rate: () => chaseRate(world), hash: () => stateHash(rootWorld(world)), read: t => { readWorld(rootWorld(world), t); const s = mySoldier(); P.bodyQ.identity(); if (s) { quatFromUpFwdCam(P.bodyQ, s.up, s.aim); freshView(s); } }, /* (a world that is already going: the city for three) */ ahead: AHEAD_API, phase: () => world.chase && !(world.chase.calm && world.chase.phase === 'free') ? world.chase.phase : null, /* (a city at peace is not a chase that is over) */ keys: () => ({ ...KEY }), says: v => document.body.classList.toggle('duokeys', v), hear: t => PT && PT.hear(t),
    start({ scene, battle, opts }) { DUO.on = true; Audio.init(); setPadMode(false); /* (on, for a player with no mouse) */ if (scene) { enterScene(SCENE[scene], true, true); myPilot = DUO.seat; P.bodyQ.identity(); freshView(mySoldier()); } else { startBattle(battle, opts); skipIntro(); } /* (a battle has turned each to the room from their own gate already) */ SBX.rec = null; if (DUO.hands() === 'mouse') { waitFor(); lockMouse(); } else WAIT.on = false; if (PT && PT.on()) PT.began(); } };
  const when = () => { if (bootDrawn && titleFrames >= 2) DUO.join(api); else requestAnimationFrame(when); }; when(); }
// the test room (tryroom.js, mise run try): only its own build has it, and not in the frame the Bot Lab opens to jump in, nor in a half of a game for two
if (import.meta.env.VITE_TRY && !LAB_ASKS && !DUO) import('../../beside/testroom/tryroom.js').then(m => { TRY = m; FR = m.makeFrameLog(); m.startTryRoom({ b: window.__holdthat, frames: FR, hz: () => screenHz(0), lockMouse, isTouch, say: t => log(t, 'gold'), waitFor, waiting: () => WAIT.on }); });
startExtras({ sim: SIM_C, world: () => world, me: () => mySoldier(), net: () => net && net.ws ? net : null, camera, scene, cancelHold: () => wrist.release(true),
  ops: (...l) => { if (!state.online) OPS.push(...l); }, play: (id, o) => { if (typeof id !== 'string' || !Object.hasOwn(SCENE, id) || state.online) return false; Audio.init(); if (state.mode !== 'play') leaveMenu('title'); loadScene(id, !!(o && o.seat === true)); lockMouse(); return true; } }); // a server's extras, when it has them (extras.js)
