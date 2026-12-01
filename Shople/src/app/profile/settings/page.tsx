'use client';

import { useEffect, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";
import AvatarUploader from "@/components/profile/AvatarUploader";
import LoginHistorySection from "@/components/profile/LoginHistorySection";

// ─── Типы ───────────────────────────────────────────────────────────
interface NotificationSettings {
  newSubscribers: boolean;
  likesComments: boolean;
  sales: boolean;
}

type FormStatus = "idle" | "saving" | "success" | "error";

// ─── Секция: Профиль ──────────────────────────────────────────────
function ProfileSection({
  onSave,
}: {
  onSave: (data: {
    displayName: string;
    username: string;
    email: string;
    bio: string;
  }) => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<FormStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Подтягиваем текущие данные профиля
  useEffect(() => {
    let alive = true;
    ;(async () => {
      const supabase = createBrowserClient();
      if (!supabase) return;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !alive) return;

      setEmail(user.email ?? "");

      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name, username, bio, avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      if (!alive) return;
      if (profile?.display_name) setDisplayName(profile.display_name);
      if (profile?.username) setUsername(profile.username);
      if (profile?.bio) setBio(profile.bio);
      if (profile?.avatar_url) setAvatarUrl(profile.avatar_url);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const handleSave = async () => {
    setStatus("saving");
    setErrorMessage(null);
    try {
      await onSave({ displayName, username, email, bio });
      setStatus("success");
      setTimeout(() => setStatus("idle"), 2000);
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : "Не удалось сохранить");
      setStatus("error");
      setTimeout(() => setStatus("idle"), 5000);
    }
  };

  return (
    <div className="fade-card p-6 fade-up">
      <h2 className="text-xl text-white font-bold mb-6">Профиль</h2>

      <div className="mb-6">
        <AvatarUploader initialAvatarUrl={avatarUrl} displayName={displayName || "Профиль"} />
      </div>

      <div className="space-y-5">
        {/* Отображаемое имя */}
        <div>
          <label
            htmlFor="displayName"
            className="block text-sm text-white/60 mb-2 font-medium"
          >
            Отображаемое имя
          </label>
          <input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Ваше имя"
            className="fade-input w-full"
            aria-describedby="displayName-hint"
          />
          <p id="displayName-hint" className="text-white/30 text-xs mt-1.5">
            Как вас будут видеть подписчики
          </p>
        </div>

        {/* Никнейм (@username) */}
        <div>
          <label
            htmlFor="username"
            className="block text-sm text-white/60 mb-2 font-medium"
          >
            Никнейм
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 select-none">
              @
            </span>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) =>
                setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
              }
              placeholder="nickname"
              maxLength={30}
              className="fade-input w-full pl-9"
              aria-describedby="username-hint"
            />
          </div>
          <p id="username-hint" className="text-white/30 text-xs mt-1.5">
            Уникальный ник: латиница, цифры и _, от 3 до 30 символов
          </p>
        </div>

        {/* Email (readonly) */}
        <div>
          <label
            htmlFor="email"
            className="block text-sm text-white/60 mb-2 font-medium"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            readOnly
            placeholder="email@example.com"
            className="fade-input w-full cursor-not-allowed opacity-50"
            aria-describedby="email-hint"
          />
          <p id="email-hint" className="text-white/30 text-xs mt-1.5">
            Email нельзя изменить
          </p>
        </div>

        {/* Био */}
        <div>
          <label
            htmlFor="bio"
            className="block text-sm text-white/60 mb-2 font-medium flex items-center justify-between"
          >
            <span>О себе</span>
            <span
              className={`text-xs tabular-nums ${
                bio.length >= 200
                  ? "text-red-400"
                  : bio.length >= 170
                  ? "text-amber-400"
                  : "text-white/30"
              }`}
            >
              {bio.length}/200
            </span>
          </label>
          <textarea
            id="bio"
            value={bio}
            onChange={(e) => {
              if (e.target.value.length <= 200) {
                setBio(e.target.value);
              }
            }}
            placeholder="Расскажите о себе..."
            rows={3}
            maxLength={200}
            className="fade-input w-full resize-none"
            aria-describedby="bio-hint"
          />
          <p id="bio-hint" className="text-white/30 text-xs mt-1.5">
            Максимум 200 символов
          </p>
        </div>

        {/* Кнопка сохранения */}
        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={handleSave}
            disabled={status === "saving" || !displayName.trim()}
            className={`fade-button flex items-center gap-2 ${
              status === "saving" || !displayName.trim()
                ? "opacity-50 cursor-not-allowed"
                : ""
            }`}
            aria-label="Сохранить изменения профиля"
          >
            {status === "saving" ? (
              <>
                <svg
                  className="w-4 h-4 animate-spin"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                <span>Сохранение…</span>
              </>
            ) : status === "success" ? (
              <>
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
                <span>Сохранено</span>
              </>
            ) : (
              <span>Сохранить</span>
            )}
          </button>

          {errorMessage && (
            <p className="mt-2 text-xs text-red-400 bg-red-500/10 rounded-lg px-3 py-2">
              {errorMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Секция: Безопасность ─────────────────────────────────────────
function SecuritySection({
  onPasswordChange,
}: {
  onPasswordChange: (data: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<void>;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<FormStatus>("idle");
  const [showPasswords, setShowPasswords] = useState(false);
  // Раньше при ошибке менялся только статус — пользователь не видел причины
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleChangePassword = async () => {
    setErrorMessage(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setStatus("error");
      setErrorMessage("Заполните все три поля");
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus("error");
      setErrorMessage("Пароли не совпадают");
      return;
    }
    if (newPassword.length < 8) {
      setStatus("error");
      setErrorMessage("Новый пароль короче 8 символов");
      return;
    }

    setStatus("saving");
    try {
      await onPasswordChange({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setStatus("success");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => setStatus("idle"), 2000);
    } catch (error) {
      setStatus("error");
      setErrorMessage(
        error instanceof Error ? error.message : "Не удалось изменить пароль",
      );
      setTimeout(() => setStatus("idle"), 3000);
    }
  };

  const passwordStrength = (pw: string) => {
    if (!pw) return { level: 0, label: "", color: "" };
    if (pw.length < 6) return { level: 1, label: "Слабый", color: "text-red-400" };
    if (pw.length < 10) return { level: 2, label: "Средний", color: "text-amber-400" };
    return { level: 3, label: "Сильный", color: "text-emerald-400" };
  };

  const strength = passwordStrength(newPassword);

  return (
    <div className="fade-card p-6 fade-up">
      <h2 className="text-xl text-white font-bold mb-6">Безопасность</h2>

      <div className="space-y-5">
        {/* Текущий пароль */}
        <div>
          <label
            htmlFor="currentPassword"
            className="block text-sm text-white/60 mb-2 font-medium"
          >
            Текущий пароль
          </label>
          <input
            id="currentPassword"
            type={showPasswords ? "text" : "password"}
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              if (status === "error") setStatus("idle");
            }}
            placeholder="Введите текущий пароль"
            className="fade-input w-full"
          />
        </div>

        {/* Новый пароль */}
        <div>
          <label
            htmlFor="newPassword"
            className="block text-sm text-white/60 mb-2 font-medium"
          >
            Новый пароль
          </label>
          <input
            id="newPassword"
            type={showPasswords ? "text" : "password"}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (status === "error") setStatus("idle");
            }}
            placeholder="Минимум 8 символов"
            className="fade-input w-full"
          />
          {newPassword && (
            <div className="flex items-center gap-2 mt-2">
              <div className="flex gap-1 flex-1">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                      i <= strength.level
                        ? strength.color === "text-red-400"
                          ? "bg-red-400"
                          : strength.color === "text-amber-400"
                          ? "bg-amber-400"
                          : "bg-emerald-400"
                        : "bg-white/10"
                    }`}
                  />
                ))}
              </div>
              <span className={`text-xs font-medium ${strength.color}`}>
                {strength.label}
              </span>
            </div>
          )}
        </div>

        {/* Подтверждение пароля */}
        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-sm text-white/60 mb-2 font-medium"
          >
            Подтверждение пароля
          </label>
          <input
            id="confirmPassword"
            type={showPasswords ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (status === "error") setStatus("idle");
            }}
            placeholder="Повторите новый пароль"
            className={`fade-input w-full ${
              confirmPassword && confirmPassword !== newPassword
                ? "ring-1 ring-red-500/50"
                : ""
            }`}
          />
          {confirmPassword && newPassword !== confirmPassword && (
            <p className="text-red-400 text-xs mt-1.5">Пароли не совпадают</p>
          )}
        </div>

        {/* Переключатель видимости паролей */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPasswords(!showPasswords)}
            className="text-xs text-white/40 hover:text-white/70 transition-colors duration-200"
            aria-label={showPasswords ? "Скрыть пароли" : "Показать пароли"}
          >
            {showPasswords ? "Скрыть пароли" : "Показать пароли"}
          </button>
        </div>

        {/* Кнопка изменения пароля */}
        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={handleChangePassword}
            disabled={
              status === "saving" ||
              !currentPassword ||
              !newPassword ||
              !confirmPassword ||
              newPassword !== confirmPassword ||
              newPassword.length < 8
            }
            className={`fade-button flex items-center gap-2 ${
              status === "saving" ||
              !currentPassword ||
              !newPassword ||
              !confirmPassword ||
              newPassword !== confirmPassword ||
              newPassword.length < 8
                ? "opacity-50 cursor-not-allowed"
                : ""
            }`}
            aria-label="Изменить пароль"
          >
            {status === "saving" ? (
              <>
                <svg
                  className="w-4 h-4 animate-spin"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                <span>Изменение…</span>
              </>
            ) : status === "success" ? (
              <>
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
                <span>Пароль изменён</span>
              </>
            ) : (
              <span>Изменить пароль</span>
            )}
          </button>

          {errorMessage && status !== "success" && (
            <p role="alert" className="text-sm text-red-400">
              {errorMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Секция: Уведомления ──────────────────────────────────────────
function NotificationsSection({
  settings,
  onChange,
}: {
  settings: NotificationSettings;
  onChange: (settings: NotificationSettings) => void;
}) {
  const toggle = (key: keyof NotificationSettings) => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  const items: {
    key: keyof NotificationSettings;
    label: string;
    description: string;
    icon: string;
  }[] = [
    {
      key: "newSubscribers",
      label: "Новые подписчики",
      description: "Уведомлять, когда кто-то подписывается на ваш канал",
      icon: "👥",
    },
    {
      key: "likesComments",
      label: "Лайки и комментарии",
      description: "Уведомлять о новых лайках и комментариях к вашим видео",
      icon: "💬",
    },
    {
      key: "sales",
      label: "Продажи товаров",
      description: "Уведомлять о покупках через ваши ссылки",
      icon: "🛒",
    },
  ];

  return (
    <div className="fade-card p-6 fade-up">
      <h2 className="text-xl text-white font-bold mb-2">Уведомления</h2>
      <p className="text-white/40 text-sm mb-6">
        Выберите, какие уведомления вы хотите получать
      </p>

      <div className="space-y-4">
        {items.map((item) => (
          <label
            key={item.key}
            className={`flex items-start gap-4 p-4 rounded-2xl transition-all duration-200 cursor-pointer ${
              settings[item.key]
                ? "bg-white/[0.04]"
                : "hover:bg-white/[0.02]"
            }`}
          >
            {/* Настоящий checkbox: клик по подписи и клавиатура работают
                штатно. Раньше role="checkbox" висел на div внутри label —
                клик по тексту строки не переключал настройку. */}
            <input
              type="checkbox"
              checked={settings[item.key]}
              onChange={() => toggle(item.key)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`flex-shrink-0 mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all duration-200 ${
                settings[item.key]
                  ? "bg-[var(--accent)] border-[var(--accent)]"
                  : "border-white/20"
              }`}
            >
              {settings[item.key] && (
                <svg
                  className="w-3 h-3 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={3}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              )}
            </span>

            {/* Текст */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base">{item.icon}</span>
                <span className="text-white/90 text-sm font-medium">
                  {item.label}
                </span>
              </div>
              <p className="text-white/35 text-xs mt-0.5">{item.description}</p>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}

// ─── Секция: Опасная зона ─────────────────────────────────────────
function DangerZone({
  onDelete,
}: {
  onDelete: () => void;
}) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [status, setStatus] = useState<FormStatus>("idle");

  const handleDelete = () => {
    if (confirmText !== "Удалить") return;
    setStatus("saving");
    setTimeout(() => {
      onDelete();
    }, 800);
  };

  return (
    <div className="fade-card p-6 fade-up border-red-500/20">
      <h2 className="text-xl text-red-400 font-bold mb-2">Опасная зона</h2>
      <p className="text-white/40 text-sm mb-6">
        необратимые действия с аккаунтом
      </p>

      <div className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-red-500/5 border border-red-500/10">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-red-400 text-sm font-medium">
              Удалить аккаунт
            </span>
          </div>
          <p className="text-white/30 text-xs">
            Это действие нельзя отменить. Все ваши видео, товары и данные будут
            удалены навсегда.
          </p>
        </div>

        {!showConfirm ? (
          <button
            onClick={() => setShowConfirm(true)}
            className="flex-shrink-0 px-4 py-2 text-sm text-red-400 border border-red-500/30 rounded-xl hover:bg-red-500/10 hover:border-red-500/50 transition-all duration-200"
            aria-label="Начать процесс удаления аккаунта"
          >
            Удалить аккаунт
          </button>
        ) : (
          <div className="flex-shrink-0 space-y-3 w-full max-w-xs">
            <p className="text-red-400/80 text-xs">
              Для подтверждения введите <strong className="text-red-400">Удалить</strong>
            </p>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Удалить"
              className="fade-input w-full text-sm py-2.5"
              aria-label="Введите Удалить для подтверждения"
            />
            <div className="flex gap-2">
              <button
                onClick={handleDelete}
                disabled={
                  status === "saving" || confirmText !== "Удалить"
                }
                className={`flex-1 py-2 text-sm font-medium rounded-xl transition-all duration-200 ${
                  status === "saving" || confirmText !== "Удалить"
                    ? "bg-red-500/20 text-red-400/40 cursor-not-allowed"
                    : "bg-red-500 text-white hover:bg-red-600"
                }`}
                aria-label="Подтвердить удаление аккаунта"
              >
                {status === "saving" ? "Удаление…" : "Подтвердить"}
              </button>
              <button
                onClick={() => {
                  setShowConfirm(false);
                  setConfirmText("");
                }}
                className="flex-1 py-2 text-sm font-medium rounded-xl bg-white/5 text-white/50 hover:bg-white/10 hover:text-white/70 transition-all duration-200"
                aria-label="Отменить удаление аккаунта"
              >
                Отмена
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Основная страница ──────────────────────────────────────────────
/** Ключ локального хранения настроек уведомлений (отдельной таблицы пока нет). */
const NOTIFICATION_SETTINGS_KEY = "shople:notification-settings";

const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  newSubscribers: true,
  likesComments: true,
  sales: false,
};

export default function ProfileSettings() {
  const [notifications, setNotifications] = useState<NotificationSettings>(
    DEFAULT_NOTIFICATIONS,
  );

  // Ранее настройки только записывались: после перезагрузки галочки
  // возвращались к дефолту, хотя интерфейс обещал сохранение.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(NOTIFICATION_SETTINGS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
      setNotifications({
        newSubscribers:
          typeof parsed.newSubscribers === "boolean"
            ? parsed.newSubscribers
            : DEFAULT_NOTIFICATIONS.newSubscribers,
        likesComments:
          typeof parsed.likesComments === "boolean"
            ? parsed.likesComments
            : DEFAULT_NOTIFICATIONS.likesComments,
        sales:
          typeof parsed.sales === "boolean"
            ? parsed.sales
            : DEFAULT_NOTIFICATIONS.sales,
      });
    } catch {
      // localStorage недоступен или данные повреждены — остаёмся на дефолте
    }
  }, []);

  const handleProfileSave = async (data: {
    displayName: string;
    username: string;
    email: string;
    bio: string;
  }) => {
    const supabase = createBrowserClient();
    if (!supabase) throw new Error("Supabase не настроен");

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Не авторизован");

    // Валидация ника (дублируется CHECK-ом в БД)
    const username = data.username.trim().toLowerCase();
    if (username && !/^[a-z0-9_]{3,30}$/.test(username)) {
      throw new Error("Ник: 3–30 символов, только латиница, цифры и _");
    }

    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: data.displayName.trim() || null,
        username: username || null,
        bio: data.bio.trim() || null,
      })
      .eq("id", user.id);

    if (error) {
      if (error.code === "23505") {
        throw new Error("Этот никнейм уже занят");
      }
      throw new Error(error.message);
    }
  };

  const handlePasswordChange = async (data: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => {
    if (data.newPassword !== data.confirmPassword) {
      throw new Error("Пароли не совпадают");
    }
    if (data.newPassword.length < 6) {
      throw new Error("Пароль короче 6 символов");
    }

    const supabase = createBrowserClient();
    if (!supabase) throw new Error("Supabase не настроен");

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) throw new Error("Не авторизован");

    // Проверяем текущий пароль — иначе смена пройдёт «вслепую»
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: data.currentPassword,
    });
    if (verifyError) throw new Error("Текущий пароль неверен");

    const { error } = await supabase.auth.updateUser({ password: data.newPassword });
    if (error) throw new Error(error.message);
  };

  const handleNotificationsChange = (settings: NotificationSettings) => {
    setNotifications(settings);
    // Отдельной таблицы настроек пока нет — храним локально
    try {
      localStorage.setItem(NOTIFICATION_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // localStorage может быть недоступен
    }
  };

  const handleDeleteAccount = () => {
    // Удаление пользователя требует service-ключа на сервере — пока недоступно
    alert(
      "Удаление аккаунта пока недоступно. Напишите в поддержку — мы удалим аккаунт и все видео."
    );
  };

  return (
    <div className="p-8 min-h-screen">
      {/* Header */}
      <div className="mb-10 fade-up">
        <h1 className="text-4xl text-white mb-2">Настройки</h1>
        <p className="text-white/50 text-sm">
          Управляйте профилем, безопасностью и уведомлениями
        </p>
      </div>

      {/* Секции настроек */}
      <div className="space-y-6 max-w-2xl">
        <ProfileSection onSave={handleProfileSave} />
        <SecuritySection onPasswordChange={handlePasswordChange} />
        <LoginHistorySection />
        <NotificationsSection
          settings={notifications}
          onChange={handleNotificationsChange}
        />
        <DangerZone onDelete={handleDeleteAccount} />
      </div>
    </div>
  );
}
