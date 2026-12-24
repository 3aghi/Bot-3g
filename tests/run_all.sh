#!/usr/bin/env bash
# همهٔ آزمون‌ها (Node ≥ 22.13 و python3 لازم است)
set -e
cd "$(dirname "$0")/.."
export SAGHI_NO_REMOTE=1
N="node --no-warnings --import ./tests/register.mjs"
T=$(mktemp -d)
$N tests/test_schema.mjs
node tests/test_catalog.mjs
node tests/test_multi_manager_static.mjs
$N tests/test_atomicity.mjs
$N tests/test_mini.mjs
$N tests/test_keys.mjs
$N tests/test_gift_phone.mjs
$N tests/test_fun_admin.mjs
$N tests/test_fun_engine.mjs
$N tests/test_fun_gate.mjs
$N tests/test_pvp_admin.mjs
$N tests/test_pvp_ai.mjs
$N tests/test_pool_progression.mjs
$N tests/test_pool_missions.mjs
$N tests/test_pool_achievements.mjs
$N tests/test_pool_economy.mjs
$N tests/test_pool_retention.mjs
$N tests/test_pool_lobby.mjs
$N tests/test_usd.mjs
$N tests/test_usd_check.mjs
$N tests/test_fee24.mjs
$N tests/test_ui_boot.mjs
$N tests/test_self_rx.mjs
$N tests/test_chain.mjs
$N tests/test_gifts.mjs
$N tests/test_pool_levels.mjs
$N tests/test_pool_pets.mjs
$N tests/test_pool_factory.mjs
$N tests/test_pool_relationships.mjs
$N tests/test_pool_owner.mjs
$N tests/test_pool_owner_ext.mjs
$N tests/test_pool_more.mjs
$N tests/test_pool_cchal.mjs
$N tests/test_pool_vip.mjs
$N tests/test_pool_life.mjs
$N tests/test_pool_arena.mjs
$N tests/test_pool_fight.mjs
$N tests/test_pool_groups.mjs
$N tests/test_pool_clans.mjs
$N tests/test_pool_leaderboards.mjs
$N tests/test_pool_market.mjs
$N tests/test_pool_referrals.mjs
# همان آزمون‌ها در حالت Telegram Serverless (بدون trigger)
POOL_SERVERLESS=1 $N tests/test_pool_market.mjs
POOL_SERVERLESS=1 $N tests/test_pool_referrals.mjs
POOL_SERVERLESS=1 $N tests/test_pool_cchal.mjs
$N tests/test_pool_property.mjs
$N tests/test_mini_build.mjs
$N tests/test_mini_bots.mjs
$N tests/test_mini_income.mjs
$N tests/test_stake.mjs
$N tests/test_billboard.mjs
$N tests/test_shop.mjs
$N tests/test_wheel.mjs
$N tests/test_game_words.mjs
$N tests/test_game_owner.mjs
$N tests/test_talk.mjs
$N tests/test_account_need.mjs
$N tests/test_tasks.mjs
$N tests/test_g3.mjs
$N tests/test_boost.mjs
$N tests/test_pvp_bomb.mjs
$N tests/test_pvp_chess.mjs
$N tests/test_pvp_tank.mjs
$N tests/test_pvp_parity.mjs
$N tests/test_pvp_settle.mjs
$N tests/test_pvp_manager.mjs
$N tests/test_mini_pricing.mjs
$N tests/test_owner_fin.mjs
$N tests/test_shop_auto.mjs
$N tests/test_admin_settings.mjs
$N tests/test_linkdoni.mjs
$N tests/test_self_acl.mjs
$N tests/test_owner_set.mjs
$N tests/test_accs.mjs
$N tests/test_subroute.mjs
$N tests/test_user_ui.mjs
$N tests/test_sb.mjs
$N tests/test_sb_plus.mjs
$N tests/test_sb_assist.mjs
$N tests/test_sb_smart.mjs
$N tests/test_apicreds.mjs
$N tests/test_owner_ops.mjs
$N tests/test_mini_report.mjs
$N tests/test_restore.mjs
$N tests/test_pool.mjs
$N tests/test_pool_farm.mjs
$N tests/test_ton.mjs
$N tests/test_probe.mjs
node scripts/build_bots.mjs all >/dev/null
$N tests/test_uploader.mjs
$N tests/test_anon.mjs
SAGHI_NO_REMOTE= $N tests/test_remote_host.mjs
$N tests/test_child_backup.mjs
$N tests/test_daily_backup.mjs
$N tests/test_gate.mjs
$N tests/test_checks.mjs
$N tests/test_groupmgr.mjs
$N tests/test_member.mjs
$N tests/sim/sim_children.mjs 20261 600
$N tests/test_traits.mjs
$N tests/test_gram.mjs
$N tests/test_ai_host.mjs
$N tests/test_ai_self.mjs
$N tests/test_mini_ai.mjs
$N tests/test_money_safety.mjs
$N tests/test_wide.mjs
$N tests/test_contest.mjs
$N tests/test_stars.mjs
node tests/test_tg_bundle.mjs
bash tests/run_parity.sh 7 11 23
python3 tests/gen_scenario.py 31 700 > $T/sc.json && python3 -I tests/run_py.py $T/sc.json $T/py.db > /dev/null
$N tests/test_import.mjs $T/py.db $T/export.json
node scripts/check.mjs
