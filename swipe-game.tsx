"use client";

import Image from "next/image";
import {
  Download,
  Guitar,
  Pause,
  PersonStanding,
  Play,
  RotateCcw,
  Timer,
  TrainFront,
  Utensils,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  playCorrectSound,
  playWinSound,
  playWrongSound,
  startGameMusic,
  type MusicHandle,
} from "@/lib/game-music";
import { cn } from "@/lib/utils";

const GOAL = 3;
const SWIPE_THRESHOLD = 56;
const TASK_MS = 3000;
const RESULT_MS = 900;
const TICK_MS = 100;

const ONIGIRI_SRC = "/game/onigiri.png";

type ActionKind = "eat" | "play";
type TaskKind = "feed" | "play";
type Pose = "stand" | ActionKind;
type Phase = "ready" | "playing" | "won";
type Flash = {
  ok: boolean;
  pose: Pose;
  text: string;
  Icon: LucideIcon;
  image?: string;
};

const POSE_CONTENT: Record<Pose, { src: string; alt: string; label: string }> = {
  stand: {
    src: "/game/pose-stand.jpg",
    alt: "Басист стоит и ждёт задания",
    label: "Просто стоит",
  },
  eat: {
    src: "/game/pose-eat.jpg",
    alt: "Басист ест онигири",
    label: "Ест онигири",
  },
  play: {
    src: "/game/pose-play.jpg",
    alt: "Басист усердно играет на гитаре",
    label: "Играет на гитаре",
  },
};

const POSE_ICON: Record<Pose, LucideIcon> = {
  stand: PersonStanding,
  eat: Utensils,
  play: Guitar,
};

const TASK_CONTENT: Record<TaskKind, { text: string; Icon: LucideIcon }> = {
  feed: { text: "Покорми!", Icon: Utensils },
  play: { text: "Играй на гитаре!", Icon: Guitar },
};

const TASK_ACTION: Record<TaskKind, ActionKind> = {
  feed: "eat",
  play: "play",
};

const WIN_CONTENT = {
  src: "/game/win-train.jpg",
  alt: "Басист едет домой на поезде",
  label: "Едет на поезде",
};

const SIZES = "(min-width: 640px) 576px, calc(100vw - 2rem)";

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const clamp01 = (value: number) => clamp(value, 0, 1);

export function SwipeGame() {
  const [phase, setPhase] = useState<Phase>("ready");
  const [task, setTask] = useState<TaskKind>("feed");
  const [taskNo, setTaskNo] = useState(0);
  const [score, setScore] = useState(0);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [countdown, setCountdown] = useState(TASK_MS / 1000);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [musicOn, setMusicOn] = useState(false);
  const [paused, setPaused] = useState(false);

  const musicRef = useRef<MusicHandle | null>(null);
  const phaseRef = useRef<Phase>("ready");
  const taskRef = useRef<TaskKind>("feed");
  const taskIndexRef = useRef(0);
  const scoreRef = useRef(0);
  const flashRef = useRef<Flash | null>(null);
  const startedAtRef = useRef(0);
  const deadlineRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const resultTimerRef = useRef<number | null>(null);
  const timeoutRef = useRef<() => void>(() => {});
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const pausedRef = useRef(false);
  const pausedAtRef = useRef(0);
  const taskRemainingRef = useRef<number | null>(null);
  const resultDeadlineRef = useRef(0);
  const resultRemainingRef = useRef<number | null>(null);
  const lastResultOkRef = useRef(false);
  const advanceRef = useRef<() => void>(() => {});

  const clearTimers = useCallback(() => {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (resultTimerRef.current !== null) {
      window.clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }
  }, []);

  const setMusic = useCallback((on: boolean) => {
    if (on) {
      if (!musicRef.current) {
        musicRef.current = startGameMusic();
      }
      setMusicOn(true);
    } else {
      musicRef.current?.stop();
      musicRef.current = null;
      setMusicOn(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      musicRef.current?.stop();
      musicRef.current = null;
    };
  }, [clearTimers]);

  const startTick = useCallback(() => {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
    }
    tickRef.current = window.setInterval(() => {
      const remaining = deadlineRef.current - performance.now();
      if (remaining <= 0) {
        if (tickRef.current !== null) {
          window.clearInterval(tickRef.current);
          tickRef.current = null;
        }
        timeoutRef.current();
      } else {
        setCountdown(remaining / 1000);
      }
    }, TICK_MS);
  }, []);

  const advanceAfterResult = useCallback(() => {
    resultTimerRef.current = null;
    const correct = lastResultOkRef.current;
    flashRef.current = null;
    setFlash(null);
    if (correct && scoreRef.current >= GOAL) {
      musicRef.current?.stop();
      musicRef.current = null;
      setMusicOn(false);
      playWinSound();
      phaseRef.current = "won";
      pausedRef.current = false;
      setPaused(false);
      setElapsed((performance.now() - startedAtRef.current) / 1000);
      setPhase("won");
      return;
    }
    const index = taskIndexRef.current + 1;
    taskIndexRef.current = index;
    const nextKind: TaskKind =
      index === 1 ? "play" : Math.random() < 0.5 ? "feed" : "play";
    taskRef.current = nextKind;
    setTask(nextKind);
    setTaskNo(index);
    setCountdown(TASK_MS / 1000);
    deadlineRef.current = performance.now() + TASK_MS;
    startTick();
  }, [startTick]);

  useEffect(() => {
    advanceRef.current = advanceAfterResult;
  }, [advanceAfterResult]);

  const finishRound = useCallback(
    (result: Flash) => {
      if (
        phaseRef.current !== "playing" ||
        pausedRef.current ||
        flashRef.current
      ) {
        return;
      }
      if (tickRef.current !== null) {
        window.clearInterval(tickRef.current);
        tickRef.current = null;
      }
      flashRef.current = result;
      setFlash(result);
      if (result.ok) {
        playCorrectSound();
      } else {
        playWrongSound();
      }
      lastResultOkRef.current = result.ok;
      if (result.ok) {
        scoreRef.current += 1;
        setScore(scoreRef.current);
      }
      resultDeadlineRef.current = performance.now() + RESULT_MS;
      resultTimerRef.current = window.setTimeout(
        () => advanceRef.current(),
        RESULT_MS
      );
    },
    []
  );

  const perform = useCallback(
    (action: ActionKind) => {
      if (
        phaseRef.current !== "playing" ||
        pausedRef.current ||
        flashRef.current
      ) {
        return;
      }
      const correct = TASK_ACTION[taskRef.current] === action;
      finishRound({
        ok: correct,
        pose: action,
        text: correct ? "Отлично!" : "Мимо!",
        Icon: action === "eat" ? Utensils : Guitar,
        image: action === "eat" ? ONIGIRI_SRC : undefined,
      });
    },
    [finishRound]
  );

  const handleTimeout = useCallback(() => {
    finishRound({ ok: false, pose: "stand", text: "Не успел!", Icon: Timer });
  }, [finishRound]);

  useEffect(() => {
    timeoutRef.current = handleTimeout;
  }, [handleTimeout]);

  const pauseGame = useCallback(() => {
    if (phaseRef.current !== "playing" || pausedRef.current) return;
    pausedRef.current = true;
    pausedAtRef.current = performance.now();
    if (tickRef.current !== null) {
      taskRemainingRef.current = Math.max(
        deadlineRef.current - performance.now(),
        0
      );
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (resultTimerRef.current !== null) {
      resultRemainingRef.current = Math.max(
        resultDeadlineRef.current - performance.now(),
        0
      );
      window.clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }
    musicRef.current?.stop();
    musicRef.current = null;
    setPaused(true);
  }, []);

  const resumeGame = useCallback(() => {
    if (phaseRef.current !== "playing" || !pausedRef.current) return;
    pausedRef.current = false;
    startedAtRef.current += performance.now() - pausedAtRef.current;
    if (musicOn && !musicRef.current) {
      musicRef.current = startGameMusic();
    }
    if (flashRef.current) {
      const remaining = resultRemainingRef.current ?? RESULT_MS;
      resultRemainingRef.current = null;
      resultDeadlineRef.current = performance.now() + remaining;
      resultTimerRef.current = window.setTimeout(
        () => advanceRef.current(),
        remaining
      );
    } else {
      const remaining = taskRemainingRef.current ?? TASK_MS;
      taskRemainingRef.current = null;
      setCountdown(remaining / 1000);
      deadlineRef.current = performance.now() + remaining;
      startTick();
    }
    setPaused(false);
  }, [musicOn, startTick]);

  const startGame = useCallback(() => {
    clearTimers();
    pausedRef.current = false;
    taskRemainingRef.current = null;
    resultRemainingRef.current = null;
    setPaused(false);
    if (!musicRef.current) {
      musicRef.current = startGameMusic();
      setMusicOn(true);
    }
    scoreRef.current = 0;
    taskIndexRef.current = 0;
    taskRef.current = "feed";
    flashRef.current = null;
    startedAtRef.current = performance.now();
    deadlineRef.current = performance.now() + TASK_MS;
    setDrag(null);
    setScore(0);
    setElapsed(null);
    setFlash(null);
    setTask("feed");
    setTaskNo(0);
    setCountdown(TASK_MS / 1000);
    phaseRef.current = "playing";
    setPhase("playing");
    startTick();
  }, [clearTimers, startTick]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === "ArrowLeft") perform("eat");
      if (event.key === "ArrowRight") perform("play");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [perform]);

  const dragging = drag !== null;

  const canInteract = () =>
    phaseRef.current === "playing" &&
    !pausedRef.current &&
    !flashRef.current;

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract()) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    startRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || !canInteract()) return;
    const next = { dx: event.clientX - start.x, dy: event.clientY - start.y };
    dragRef.current = next;
    setDrag(next);
  };

  const finishDrag = () => {
    startRef.current = null;
    const current = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!current || !canInteract()) return;
    const { dx, dy } = current;
    if (Math.abs(dx) >= SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
      perform(dx < 0 ? "eat" : "play");
    }
  };

  const dx = drag?.dx ?? 0;
  const dy = drag?.dy ?? 0;
  const cardTransform = dragging
    ? `translate3d(${clamp(dx * 0.4, -120, 120)}px, ${clamp(dy * 0.2, -60, 60)}px, 0) rotate(${clamp(dx * 0.03, -6, 6)}deg)`
    : undefined;

  const leftHintOpacity = dragging ? clamp01(-dx / 96) : 0;
  const rightHintOpacity = dragging ? clamp01(dx / 96) : 0;

  const shownPose: Pose = flash?.pose ?? "stand";
  const badge: { Icon: LucideIcon; image?: string; label: string } =
    phase === "won"
      ? { Icon: TrainFront, label: WIN_CONTENT.label }
      : shownPose === "eat"
        ? { Icon: Utensils, image: ONIGIRI_SRC, label: POSE_CONTENT.eat.label }
        : { Icon: POSE_ICON[shownPose], label: POSE_CONTENT[shownPose].label };
  const BadgeIcon = badge.Icon;

  const TaskIcon = TASK_CONTENT[task].Icon;

  return (
    <section className="w-full max-w-xl space-y-6">
      <div className="relative space-y-2 text-center">
        {phase === "playing" ? (
          <Button
            variant="ghost"
            size="icon"
            className="absolute left-0 top-0"
            onClick={() => (paused ? resumeGame() : pauseGame())}
            aria-label={paused ? "Продолжить игру" : "Поставить на паузу"}
            aria-pressed={paused}
          >
            {paused ? <Play /> : <Pause />}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-0 top-0"
          onClick={() => setMusic(!musicOn)}
          aria-label={musicOn ? "Выключить музыку" : "Включить музыку"}
          aria-pressed={musicOn}
        >
          {musicOn ? <Volume2 /> : <VolumeX />}
        </Button>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {phase === "won" ? "Победа!" : "Накорми басиста"}
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          {phase === "won" ? (
            <>
              Басист наелся и выиграл поездку!
              <span className="mt-1 block text-xs">
                Время: {(elapsed ?? 0).toFixed(1)} с
              </span>
            </>
          ) : (
            "Свайп влево — ест онигири. Свайп вправо — играет на гитаре."
          )}
        </p>
      </div>

      {phase === "playing" ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <div
              className="flex items-center gap-2"
              aria-label={`Счёт: ${score} из ${GOAL}`}
            >
              {Array.from({ length: GOAL }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    "h-2 w-10 rounded-full transition-colors",
                    index < score ? "bg-primary" : "bg-muted"
                  )}
                />
              ))}
              <span className="text-sm font-medium text-muted-foreground">
                {score}/{GOAL}
              </span>
            </div>
            <div
              className={cn(
                "inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums",
                countdown < 1 && "text-destructive"
              )}
            >
              <Timer className="size-4" />
              {countdown.toFixed(1)} с
            </div>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full",
                countdown < 1 ? "bg-destructive" : "bg-primary"
              )}
              style={{
                width: `${clamp01(countdown / (TASK_MS / 1000)) * 100}%`,
              }}
            />
          </div>
        </div>
      ) : null}

      <div
        className="flex min-h-12 items-center justify-center"
        aria-live="polite"
      >
        {phase === "playing" ? (
          <span
            key={taskNo}
            className={cn(
              "inline-flex animate-in items-center gap-2 rounded-full px-4 py-2 text-lg font-bold fade-in zoom-in-95 duration-300 motion-reduce:animate-none",
              flash
                ? flash.ok
                  ? "bg-primary text-primary-foreground"
                  : "bg-destructive text-destructive-foreground"
                : "bg-secondary text-secondary-foreground"
            )}
          >
            {flash ? (
              flash.image ? (
                <Image
                  src={flash.image}
                  alt=""
                  width={22}
                  height={22}
                  className="size-[22px] rounded-full"
                />
              ) : (
                <flash.Icon className="size-5" />
              )
            ) : task === "feed" ? (
              <Image
                src={ONIGIRI_SRC}
                alt=""
                width={22}
                height={22}
                className="size-[22px] rounded-full"
              />
            ) : (
              <TaskIcon className="size-5" />
            )}
            {flash ? flash.text : TASK_CONTENT[task].text}
          </span>
        ) : null}
      </div>

      <div
        className={cn(
          "relative aspect-[3/2] select-none overflow-hidden rounded-2xl border bg-card shadow-lg [-webkit-touch-callout:none] [touch-action:pan-y]",
          phase === "playing" ? "cursor-grab active:cursor-grabbing" : "cursor-default"
        )}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        <div
          className={cn(
            "absolute inset-0",
            !dragging &&
              "transition-transform duration-300 ease-out motion-reduce:transition-none"
          )}
          style={cardTransform ? { transform: cardTransform } : undefined}
        >
          {(Object.keys(POSE_CONTENT) as Pose[]).map((key) => (
            <Image
              key={key}
              src={POSE_CONTENT[key].src}
              alt={POSE_CONTENT[key].alt}
              fill
              sizes={SIZES}
              priority={key === "stand"}
              draggable={false}
              aria-hidden={shownPose !== key || phase === "won"}
              className={cn(
                "object-cover transition-opacity duration-300",
                shownPose === key && phase !== "won" ? "opacity-100" : "opacity-0"
              )}
            />
          ))}
          <Image
            src={WIN_CONTENT.src}
            alt={WIN_CONTENT.alt}
            fill
            sizes={SIZES}
            draggable={false}
            aria-hidden={phase !== "won"}
            className={cn(
              "object-cover transition-opacity duration-300",
              phase === "won" ? "opacity-100" : "opacity-0"
            )}
          />
        </div>

        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 flex w-1/2 items-center pl-4 transition-opacity duration-150"
          style={{ opacity: leftHintOpacity }}
        >
          <span className="inline-flex items-center gap-2 rounded-xl bg-background/90 px-3 py-2 text-sm font-semibold shadow-sm backdrop-blur">
            Ест
            <Image
              src={ONIGIRI_SRC}
              alt=""
              width={18}
              height={18}
              className="size-[18px] rounded-full"
            />
          </span>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 flex w-1/2 items-center justify-end pr-4 transition-opacity duration-150"
          style={{ opacity: rightHintOpacity }}
        >
          <span className="inline-flex items-center gap-2 rounded-xl bg-background/90 px-3 py-2 text-sm font-semibold shadow-sm backdrop-blur">
            <Guitar className="size-4" />
            Играет
          </span>
        </div>

        <div
          aria-live="polite"
          className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full bg-background/85 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur"
        >
          {badge.image ? (
            <Image
              src={badge.image}
              alt=""
              width={16}
              height={16}
              className="size-3.5 rounded-full"
            />
          ) : (
            <BadgeIcon className="size-3.5" />
          )}
          {badge.label}
        </div>

        {paused ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-background/70">
            <p className="text-2xl font-bold">Пауза</p>
            <Button size="lg" onClick={resumeGame}>
              <Play />
              Продолжить
            </Button>
          </div>
        ) : null}
      </div>

      {phase === "ready" ? (
        <div className="flex flex-col items-center gap-2">
          <Button size="lg" onClick={startGame}>
            <Play />
            Старт
          </Button>
          {process.env.NODE_ENV === "development" ? (
            <a
              href="/api/game-files"
              download
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              <Download className="size-3.5" />
              Скачать файлы игры
            </a>
          ) : null}
        </div>
      ) : phase === "playing" ? (
        <p className="text-center text-xs text-muted-foreground">
          Работают и стрелки ← → на клавиатуре.
        </p>
      ) : (
        <div className="flex justify-center">
          <Button size="lg" onClick={startGame}>
            <RotateCcw />
            Играть снова
          </Button>
        </div>
      )}
    </section>
  );
}
