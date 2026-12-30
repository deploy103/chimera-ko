/**
 * iPhone in silent mode: Web Audio in iOS's default "ambient" session is muted by the ring/silent
 * switch, so Play made no sound whatever the volume. Audio asks for the "playback" session first.
 */
import { describe, expect, test } from "bun:test";
import { preferPlaybackSession } from "../src/audio/session.ts";

describe("preferPlaybackSession", () => {
  test("switches iOS's ambient session to playback, which the silent switch doesn't mute", () => {
    const nav = { audioSession: { type: "auto" } };
    preferPlaybackSession(nav);
    expect(nav.audioSession.type).toBe("playback");
  });

  test("does nothing where there is no audioSession (every browser but Safari)", () => {
    expect(() => preferPlaybackSession({})).not.toThrow();
    expect(() => preferPlaybackSession(undefined)).not.toThrow();
  });

  test("a browser that refuses the session doesn't stop the audio from starting", () => {
    const nav = {
      audioSession: {
        get type() {
          return "auto";
        },
        set type(_: string) {
          throw new Error("NotAllowedError");
        },
      },
    };
    expect(() => preferPlaybackSession(nav)).not.toThrow();
  });
});
