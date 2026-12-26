import assert from "node:assert/strict";
import { test } from "node:test";
import { findVideoId } from "./shareLink.ts";

const ID = "dQw4w9WgXcQ";

test("YouTube 영상 주소에서 ID 를 찾는다", () => {
  for (const s of [
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=AbCdEf_123-xyz`,
    `https://youtu.be/${ID}?t=42&si=abc`,
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?app=desktop&v=${ID}&feature=shared`,
    `http://youtube.com/watch?v=${ID}#t=10`,
    `https://m.youtube.com/watch?v=${ID}&pp=ygU`,
    `https://youtube.com/shorts/${ID}?si=abc`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://music.youtube.com/watch?v=${ID}&si=abc`,
    `youtu.be/${ID}`,
    `HTTPS://YOUTU.BE/${ID}`,
    `이 영상 보세요: https://youtu.be/${ID}?si=abc 정말 좋아요`,
    `보세요https://youtu.be/${ID}입니다`,
    `(https://youtu.be/${ID})`,
    `제목 "무엇"\nhttps://youtu.be/${ID}\n- YouTube 앱에서 공유`,
    `https://example.com/a https://youtu.be/${ID}`,
    `https://www.youtube.com/@some https://youtu.be/${ID}`,
  ]) {
    assert.equal(findVideoId(s), ID, s);
  }
});

test("영상 주소가 아니면 null", () => {
  for (const s of [
    "",
    "안녕하세요",
    ID,
    `https://example.com/watch?v=${ID}`,
    `https://notyoutube.com/watch?v=${ID}`,
    `https://evil-youtube.com/watch?v=${ID}`,
    `https://youtube.com.evil.com/watch?v=${ID}`,
    `https://youtube.com@evil.com/watch?v=${ID}`,
    `https://notyoutu.be/${ID}`,
    "https://www.youtube.com/@handle",
    "https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw",
    "https://www.youtube.com/playlist?list=PL1234567890",
    "https://youtu.be/short",
    `https://youtu.be/${ID}extra`,
    `https://www.youtube.com/watch?v=${ID}extra`,
    `https://www.youtube.com/watch?list=x#v=${ID}`,
    `${"가".repeat(5000)} https://youtu.be/${ID}`,
  ]) {
    assert.equal(findVideoId(s), null, s.slice(0, 80));
  }
});
