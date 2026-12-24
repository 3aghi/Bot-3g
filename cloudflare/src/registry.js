// فهرست کد ربات مادر و ربات‌های فرزند (هر handler = یک نوع update).
import * as motherSchema from '../../tgcloud/schema.js';
import mMessage from '../../tgcloud/handlers/message.js';
import mCallback from '../../tgcloud/handlers/callback_query.js';
import mChatMember from '../../tgcloud/handlers/chat_member.js';
import mRemovedBoost from '../../tgcloud/handlers/removed_chat_boost.js';
import mPre from '../../tgcloud/handlers/pre_checkout_query.js';
import { onManagedBot as mManaged } from '../../tgcloud/lib/factory_chat.js';
import mMini from '../../tgcloud/endpoints/mini.js';

import * as memberSchema from '../../bots/member/tgcloud/schema.js';
import memberMessage from '../../bots/member/tgcloud/handlers/message.js';
import memberCallback from '../../bots/member/tgcloud/handlers/callback_query.js';
import memberChatMember from '../../bots/member/tgcloud/handlers/chat_member.js';
import memberMyChatMember from '../../bots/member/tgcloud/handlers/my_chat_member.js';
import { tick as memberTick } from '../../bots/member/tgcloud/lib/mg_main.js';
import * as uploaderSchema from '../../bots/uploader/tgcloud/schema.js';
import uploaderMessage from '../../bots/uploader/tgcloud/handlers/message.js';
import uploaderEdited from '../../bots/uploader/tgcloud/handlers/edited_message.js';
import { tick as uploaderTick, deliver as uploaderDeliver } from '../../bots/uploader/tgcloud/lib/up.js';
import uploaderCallback from '../../bots/uploader/tgcloud/handlers/callback_query.js';
import * as anonSchema from '../../bots/anon/tgcloud/schema.js';
import anonMessage from '../../bots/anon/tgcloud/handlers/message.js';
import anonCallback from '../../bots/anon/tgcloud/handlers/callback_query.js';
import anonInline from '../../bots/anon/tgcloud/handlers/inline_query.js';
import anonChosen from '../../bots/anon/tgcloud/handlers/chosen_inline_result.js';
import anonPre from '../../bots/anon/tgcloud/handlers/pre_checkout_query.js';
import * as groupSchema from '../../bots/groupmgr/tgcloud/schema.js';
import groupMessage from '../../bots/groupmgr/tgcloud/handlers/message.js';
import groupCallback from '../../bots/groupmgr/tgcloud/handlers/callback_query.js';
import { deliver as groupDeliver } from '../../bots/groupmgr/tgcloud/lib/gm_core.js';
import * as contestSchema from '../../bots/contest/tgcloud/schema.js';
import contestMessage from '../../bots/contest/tgcloud/handlers/message.js';
import contestCallback from '../../bots/contest/tgcloud/handlers/callback_query.js';
import contestMember from '../../bots/contest/tgcloud/handlers/my_chat_member.js';
import * as starsSchema from '../../bots/stars/tgcloud/schema.js';
import starsMessage from '../../bots/stars/tgcloud/handlers/message.js';
import starsCallback from '../../bots/stars/tgcloud/handlers/callback_query.js';
import starsBizConn from '../../bots/stars/tgcloud/handlers/business_connection.js';
import starsBizMsg from '../../bots/stars/tgcloud/handlers/business_message.js';

import * as selfSchema from '../../bots/self/tgcloud/schema.js';
import selfMessage from '../../bots/self/tgcloud/handlers/message.js';
import selfCallback from '../../bots/self/tgcloud/handlers/callback_query.js';
import selfBizConn from '../../bots/self/tgcloud/handlers/business_connection.js';
import selfInline from '../../bots/self/tgcloud/handlers/inline_query.js';
import selfBizMsg from '../../bots/self/tgcloud/handlers/business_message.js';
import { tick as selfTick, cleanup as selfCleanup, purge as selfPurge, deliver as selfDeliver } from '../../bots/self/tgcloud/lib/self_main.js';
import * as talkSchema from '../../bots/talk/tgcloud/schema.js';
import talkMessage from '../../bots/talk/tgcloud/handlers/message.js';
import talkCallback from '../../bots/talk/tgcloud/handlers/callback_query.js';
import talkMyChat from '../../bots/talk/tgcloud/handlers/my_chat_member.js';
import { tick as talkTick } from '../../bots/talk/tgcloud/lib/talk_main.js';

import * as multiSchema from '../../bots/multi/tgcloud/schema.js';
import multiMessage from '../../bots/multi/tgcloud/handlers/message.js';
import multiCallback from '../../bots/multi/tgcloud/handlers/callback_query.js';
import multiBizConn from '../../bots/multi/tgcloud/handlers/business_connection.js';
import multiInline from '../../bots/multi/tgcloud/handlers/inline_query.js';
import multiBizMsg from '../../bots/multi/tgcloud/handlers/business_message.js';
import { tick as multiTick, cleanup as multiCleanup, purge as multiPurge, deliver as multiDeliver } from '../../bots/multi/tgcloud/lib/self_main.js';
import { deliver as anonDeliver } from '../../bots/anon/tgcloud/lib/core.js';
import * as gameSchema from '../../bots/game/tgcloud/schema.js';
import gameMessage from '../../bots/game/tgcloud/handlers/message.js';
import gameCallbackQuery from '../../bots/game/tgcloud/handlers/callback_query.js';
import { tick as gameTick } from '../../bots/game/tgcloud/lib/game_main.js';
import * as mediaSchema from '../../bots/media/tgcloud/schema.js';
import mediaMessage from '../../bots/media/tgcloud/handlers/message.js';
import mediaCallbackQuery from '../../bots/media/tgcloud/handlers/callback_query.js';
import * as reactSchema from '../../bots/react/tgcloud/schema.js';
import reactMessage from '../../bots/react/tgcloud/handlers/message.js';
import reactCallbackQuery from '../../bots/react/tgcloud/handlers/callback_query.js';
import reactChannelPost from '../../bots/react/tgcloud/handlers/channel_post.js';
import reactMyChatMember from '../../bots/react/tgcloud/handlers/my_chat_member.js';
import * as storeSchema from '../../bots/store/tgcloud/schema.js';
import storeMessage from '../../bots/store/tgcloud/handlers/message.js';
import storeCallbackQuery from '../../bots/store/tgcloud/handlers/callback_query.js';
import storePreCheckoutQuery from '../../bots/store/tgcloud/handlers/pre_checkout_query.js';
import { tick as storeTick } from '../../bots/store/tgcloud/lib/store_main.js';
import * as poolSchema from '../../bots/pool/tgcloud/schema.js';
import poolMessage from '../../bots/pool/tgcloud/handlers/message.js';
import poolCallbackQuery from '../../bots/pool/tgcloud/handlers/callback_query.js';
import { tick as poolTick } from '../../bots/pool/tgcloud/lib/pool_main.js';
import { tick as anonTick } from '../../bots/anon/tgcloud/lib/main.js';
import * as giftSchema from '../../bots/gift/tgcloud/schema.js';
import giftMessage from '../../bots/gift/tgcloud/handlers/message.js';
import giftCallback from '../../bots/gift/tgcloud/handlers/callback_query.js';
import { tick as giftTick, purge as giftPurge } from '../../bots/gift/tgcloud/lib/gift_main.js';

export const MOTHER = { schema: motherSchema, handlers: { message: mMessage, callback_query: mCallback, chat_member: mChatMember, removed_chat_boost: mRemovedBoost, pre_checkout_query: mPre, managed_bot: mManaged }, endpoints: { mini: mMini } };

const start = { command: 'start', description: 'شروع / منوی اصلی' };
export const KINDS = {
  member: { schema: memberSchema, commands: [start, { command: 'menu', description: 'منو' }], handlers: { message: memberMessage, callback_query: memberCallback, chat_member: memberChatMember, my_chat_member: memberMyChatMember }, tick: memberTick },
  uploader: { schema: uploaderSchema, commands: [start], handlers: { message: uploaderMessage, callback_query: uploaderCallback, edited_message: uploaderEdited }, tick: uploaderTick, deliver: uploaderDeliver },
  anon: { schema: anonSchema, commands: [start], handlers: { message: anonMessage, callback_query: anonCallback, inline_query: anonInline, chosen_inline_result: anonChosen, pre_checkout_query: anonPre }, deliver: anonDeliver, tick: anonTick },
  groupmgr: { schema: groupSchema, commands: [start], handlers: { message: groupMessage, callback_query: groupCallback }, deliver: groupDeliver },
  contest: { schema: contestSchema, commands: [start], handlers: { message: contestMessage, callback_query: contestCallback, my_chat_member: contestMember } },
  stars: { schema: starsSchema, commands: [start], handlers: { message: starsMessage, callback_query: starsCallback, business_connection: starsBizConn, business_message: starsBizMsg } },
  // tick = کار دوره‌ای (هر دقیقه تا وقتی true برگرداند)؛ cleanup = پیش از خاموش/حذف
  self: { schema: selfSchema, commands: [start], handlers: { message: selfMessage, callback_query: selfCallback, business_connection: selfBizConn, business_message: selfBizMsg, inline_query: selfInline }, tick: selfTick, cleanup: selfCleanup, purge: selfPurge, deliver: selfDeliver },
  game: { schema: gameSchema, commands: [start], handlers: { message: gameMessage, callback_query: gameCallbackQuery }, tick: gameTick },
  multi: { schema: multiSchema, commands: [start], handlers: { message: multiMessage, callback_query: multiCallback, business_connection: multiBizConn, business_message: multiBizMsg, inline_query: multiInline }, tick: multiTick, cleanup: multiCleanup, purge: multiPurge, deliver: multiDeliver },
  media: { schema: mediaSchema, commands: [start], handlers: { message: mediaMessage, callback_query: mediaCallbackQuery } },
  react: { schema: reactSchema, commands: [start], handlers: { message: reactMessage, callback_query: reactCallbackQuery, channel_post: reactChannelPost, my_chat_member: reactMyChatMember } },
  store: { schema: storeSchema, commands: [start], handlers: { message: storeMessage, callback_query: storeCallbackQuery, pre_checkout_query: storePreCheckoutQuery }, tick: storeTick },
  talk: { schema: talkSchema, commands: [start], handlers: { message: talkMessage, callback_query: talkCallback, my_chat_member: talkMyChat }, tick: talkTick },
  pool: { schema: poolSchema, commands: [start], handlers: { message: poolMessage, callback_query: poolCallbackQuery }, tick: poolTick },
  gift: { schema: giftSchema, commands: [start], handlers: { message: giftMessage, callback_query: giftCallback }, tick: giftTick, purge: giftPurge }
};
