class ApplicationHandlerStop(Exception):
    pass


class _Flt:
    def __init__(self, name):
        self.name = name

    def __and__(self, o):
        return _Flt(f"({self.name}&{getattr(o, 'name', o)})")

    def __invert__(self):
        return _Flt(f"~{self.name}")


class _NS:
    pass


filters = _NS()
filters.ChatType = _NS()
filters.ChatType.PRIVATE = _Flt("PRIVATE")
filters.CONTACT = _Flt("CONTACT")
filters.COMMAND = _Flt("COMMAND")
filters.UpdateType = _NS()
filters.UpdateType.EDITED_MESSAGE = _Flt("EDITED")
filters.UpdateType.MESSAGE = _Flt("MSG")
filters.StatusUpdate = _NS()
filters.StatusUpdate.ALL = _Flt("STATUS")


class Defaults:
    def __init__(self, **kw):
        self.kw = kw


class _H:
    def __init__(self, *a, **kw):
        self.a, self.kw = a, kw


class CallbackQueryHandler(_H):
    pass


class CommandHandler(_H):
    pass


class MessageHandler(_H):
    pass


class TypeHandler(_H):
    pass


class ChatMemberHandler(_H):
    CHAT_MEMBER = 1
    MY_CHAT_MEMBER = 0


class MessageReactionHandler(_H):
    MESSAGE_REACTION_COUNT_UPDATED = 2


class FakeApp:
    def __init__(self, cfg):
        self.cfg, self.handlers, self.errors, self.bot_data = cfg, [], [], {}

    def add_handler(self, h, group=0):
        self.handlers.append((group, h))

    def add_error_handler(self, f):
        self.errors.append(f)

    def run_polling(self, **kw):
        self.polled = kw


class ApplicationBuilder:
    def __init__(self):
        self.cfg = {}

    def __getattr__(self, name):
        def setter(*a, **kw):
            self.cfg[name] = (a, kw)
            return self
        return setter

    def build(self):
        return FakeApp(self.cfg)


Application = FakeApp
