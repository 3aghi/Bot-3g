"""TEST DOUBLE — نه خود کتابخانه! فقط برای تست آفلاین منطق Member Getter 13 وقتی python-telegram-bot نصب نیست.
هیچ ارتباطی با تلگرام ندارد و رفتار واقعی PTB را اثبات نمی‌کند."""
import os


class TelegramObject:
    pass


class InlineKeyboardButton(TelegramObject):
    def __init__(self, text, url=None, callback_data=None, api_kwargs=None, **kw):
        if "style" in kw:
            if os.environ.get("STUB_STYLE_NATIVE", "1") != "1":
                raise TypeError("unexpected keyword style")
            self.style = kw.pop("style")
        else:
            self.style = None
        if kw:
            raise TypeError(f"unexpected kwargs {kw}")
        self.text, self.url, self.callback_data, self.api_kwargs = text, url, callback_data, api_kwargs or {}


class InlineKeyboardMarkup(TelegramObject):
    def __init__(self, inline_keyboard):
        self.inline_keyboard = [list(r) for r in inline_keyboard]


class KeyboardButton(TelegramObject):
    def __init__(self, text, request_contact=None):
        self.text, self.request_contact = text, request_contact


class ReplyKeyboardMarkup(TelegramObject):
    def __init__(self, keyboard, resize_keyboard=None, one_time_keyboard=None):
        self.keyboard = keyboard


class ReplyKeyboardRemove(TelegramObject):
    pass


class LinkPreviewOptions(TelegramObject):
    def __init__(self, is_disabled=None):
        self.is_disabled = is_disabled


class Update(TelegramObject):
    def __init__(self, **kw):
        self.callback_query = None
        self.effective_message = None
        self.effective_user = None
        self.effective_chat = None
        self.chat_member = None
        self.my_chat_member = None
        self.message_reaction_count = None
        self.__dict__.update(kw)


class InputTextMessageContent(TelegramObject):
    def __init__(self, message_text, parse_mode=None, link_preview_options=None, **kw):
        self.message_text, self.parse_mode, self.link_preview_options = message_text, parse_mode, link_preview_options


class InlineQueryResultArticle(TelegramObject):
    def __init__(self, id, title, input_message_content, reply_markup=None, **kw):
        self.id, self.title, self.input_message_content, self.reply_markup = id, title, input_message_content, reply_markup
