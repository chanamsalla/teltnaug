#!/usr/bin/env bash
# Full-suite gate. Run before every commit. Exits nonzero on any failure.
set -u
cd "$(dirname "$0")"
# P2-6: headless suites model experienced players — skip the one-time first-run tutorial overlay
# (tutorialprobe.js clears this itself to exercise the real path). Browsers never see this var.
export TELTNAUG_NO_TUTORIAL=1
HTML=../teltnaug.html
JS=teltnaug.js

# regenerate extracted JS from the html and syntax-check
sed -n '/^<script>/,/^<\/script>/p' "$HTML" | sed '1d;$d' > "$JS"
if ! node --check "$JS" 2>/dev/null; then
  echo "FAIL syntax (node --check)"; exit 1
fi

# SF-3 invariant (same check build.sh gates on): index.html is the directory-URL entry the
# service worker precaches as the offline navigation fallback — it must be a byte copy.
if ! cmp -s ../index.html ../teltnaug.html; then
  echo "FAIL index.html drifted from teltnaug.html — re-copy it: cp teltnaug.html index.html"; exit 1
fi

overall=0
run () {  # name  file  success-marker
  if out=$(node "$2" 2>&1) && echo "$out" | grep -qF "$3"; then
    echo "PASS $1"
  else
    echo "FAIL $1"; echo "$out" | grep -E '^FAIL|Error|at ' | head -8; overall=1
  fi
}

run smoke    smoketest.js     SMOKE_OK
run state    stateprobe.js    STATEPROBE_OK
run save     saveprobe.js     SAVEPROBE_OK
run art      artprobe.js      ALL_ART_TESTS_PASS
run bossart  bossartprobe.js  ALL_BOSS_ART_TESTS_PASS
run envart   envartprobe.js   ALL_ENV_ART_TESTS_PASS
run itemart  itemartprobe.js  ALL_ITEM_ART_TESTS_PASS
run projart  projartprobe.js  ALL_PROJ_ART_TESTS_PASS
run telegraph telegraphprobe.js ALL_TELEGRAPH_TESTS_PASS
run arc arcprobe.js ALL_ARC_TESTS_PASS
run fx fxprobe.js ALL_FX_TESTS_PASS
run lowhp lowhpprobe.js ALL_LOWHP_TESTS_PASS
run bossrespawn bossrespawnprobe.js ALL_BOSSRESPAWN_TESTS_PASS
run reducedfx reducedfxprobe.js ALL_REDFX_TESTS_PASS
run lighting lightingprobe.js ALL_LIGHTING_TESTS_PASS
run title    titleprobe.js    ALL_TITLE_TESTS_PASS
run class    classprobe.js    ALL_CLASS_TESTS_PASS
run hitbox   hitboxprobe.js   ALL_HITBOX_TESTS_PASS
run hosttab  hosttabprobe.js ALL_HOST_TAB_TESTS_PASS
run joincode joincodeprobe.js ALL_JOIN_CODE_TESTS_PASS
run shake    shakeprobe.js    ALL_SHAKE_TESTS_PASS
run hiscore  hiscoreprobe.js  ALL_HISCORE_TESTS_PASS
run stuck    stickprobe.js    ALL_STUCK_TESTS_PASS
run status   statusprobe.js   ALL_STATUS_TESTS_PASS
run statusef statuseffects.js ALL_STATUSEFFECTS_TESTS_PASS
run mods     modsprobe.js     ALL_MODS_TESTS_PASS
run combo    probcombo.js     ALL_COMBO_TESTS_PASS
run juice    juiceprobe.js    ALL_JUICE_TESTS_PASS
run fly      probfly.js       ALL_FLY_TESTS_PASS
run cloak    probcloak.js     ALL_CLOAK_TESTS_PASS
run powers   testpowers.js    ALL_POWERS_TESTS_PASS
run doors    doorcombatprobe.js ALL_DOOR_COMBAT_TESTS_PASS
run knight   knightprobe.js   ALL_KNIGHT_TESTS_PASS
run enemies  enemiesprobe.js  ALL_ENEMIES_TESTS_PASS
run boss     bossprobe.js     ALL_BOSS_TESTS_PASS
run milestones milestonebossprobe.js ALL_MILESTONE_BOSSES_PASS
run archetypes archprobe.js   ALL_ARCHETYPES_PASS
run bio      bioprobe.js     ALL_BIOMES_PASS
run altars   altarprobe.js  ALL_ALTARS_PASS
run npc      npcprobe.js      ALL_NPC_PASS
run crown    crownprobe.js    ALL_CROWN_PASS
run door     doorprobe.js     ALL_DOOR_PASS
run snd      sndprobe.js      ALL_SND_PASS
run mixer    mixerprobe.js    ALL_MIXER_TESTS_PASS
run gpad     guestpadprobe.js ALL_GUEST_PAD_PASS
run touch    touchprobe.js ALL_TOUCH_PASS
run cards    cardsprobe.js    ALL_CARDS_TESTS_PASS
run xp       xpprobe.js       ALL_XP_TESTS_PASS
run tiers    probtiers.js     ALL_TIER_TESTS_PASS
run meta     metaprobe.js     ALL_META_TESTS_PASS
run theme    themeprobe.js    ALL_THEME_TESTS_PASS
run rooms    roomsprobe.js    ALL_ROOMS_TESTS_PASS
run hazard   hazardprobe.js   ALL_HAZARD_TESTS_PASS
run shop     shopprobe.js     ALL_SHOP_TESTS_PASS
run coopshop coopshopprobe.js ALL_COOP_SHOP_TESTS_PASS
run finalboss finalbossprobe.js ALL_FINALBOSS_TESTS_PASS
run pad      testpad.js       ALL_PAD_TESTS_PASS
run twopad   twopadprobe.js   ALL_TWOPAD_TESTS_PASS
run pause    pauseprobe.js    ALL_PAUSE_TESTS_PASS
run tutorial tutorialprobe.js ALL_TUTORIAL_TESTS_PASS
run haptics  hapticsprobe.js  ALL_HAPTICS_TESTS_PASS
run crashsurf crashsurfaceprobe.js ALL_CRASH_SURFACE_PASS
run diff     diffprobe.js      ALL_DIFF_TESTS_PASS
run opts     testopts.js      ALL_OPTS_TESTS_PASS
run music    testmusic.js     ALL_MUSIC_TESTS_PASS
run coop     coprobep.js      ALL_COOP_TESTS_PASS
run daily    dailyprobe.js    ALL_DAILY_TESTS_PASS
run seeds    seedprobe.js     ALL_SEED_TESTS_PASS
run ach      achprobe.js      ALL_ACH_TESTS_PASS
run rush     rushprobe.js     ALL_RUSH_TESTS_PASS
run brand    brandprobe.js    ALL_BRAND_TESTS_PASS
run animation animationprobe.js ALL_ANIMATION_TESTS_PASS
run loop     loopprobe.js     ALL_LOOP_TESTS_PASS
run net      netprobe.js      ALL_NET_TESTS_PASS
run menulayout menulayoutprobe.js ALL_MENU_LAYOUT_TESTS_PASS
run snap     snapprobe.js     ALL_SNAP_TESTS_PASS
run flow     probe.js         'OPENED with key'
run gencheck gencheck.js      '"zeroLock":0,"grailFree":0,"noKeyLockedGate":500'
exit $overall
