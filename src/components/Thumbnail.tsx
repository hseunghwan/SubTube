"use client";

/* eslint-disable @next/next/no-img-element -- i.ytimg.com 썸네일을 그대로 쓴다 */
import { useEffect, useRef, useState } from "react";
import { MAY_BE_MISSING, TOP_LEVEL, fallbackLevel, isMissingThumb, levelOf, thumbSrcSet, thumbUrl, ytThumbId } from "@/lib/thumbnail";

// 영상마다 없다고 확인된 크기를 기억해 다시 그릴 때 같은 404를 부르지 않는다.
const maxLevelById = new Map<string, number>();

type Props = {
  src: string;
  /** 표시 너비. "auto"를 앞에 두어 지원 브라우저(lazy 이미지)는 실제 너비로 고르게 한다. */
  sizes: string;
};

export default function Thumbnail({ src, sizes }: Props) {
  const id = ytThumbId(src);
  if (!id) return <img src={src} alt="" loading="lazy" />;
  return <YtThumbnail key={id} id={id} sizes={sizes} />;
}

function YtThumbnail({ id, sizes }: { id: string; sizes: string }) {
  const [level, setLevel] = useState(() => maxLevelById.get(id) ?? TOP_LEVEL);
  const [shown, setShown] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  const fail = (url: string) =>
    setLevel((cur) => {
      const next = fallbackLevel(url, cur);
      if (next === null) return cur; // mqdefault까지 없으면 회색 배경만 둔다.
      maxLevelById.set(id, next);
      return next;
    });

  const check = (img: HTMLImageElement) => {
    const url = img.currentSrc || img.src;
    // mq·hq는 영상이 있으면 늘 있다. sd·maxres만 없을 수 있다.
    if (levelOf(url) < MAY_BE_MISSING) return setShown(true);
    // srcset으로 고른 이미지의 naturalWidth는 밀도로 나눈 값이라(120x90이 38x28 등) 원래 픽셀을 따로 읽는다.
    // 같은 URL이라 캐시에서 바로 나온다.
    const probe = new Image();
    probe.onload = () => (isMissingThumb(probe.naturalWidth, probe.naturalHeight) ? fail(url) : setShown(true));
    probe.onerror = () => fail(url);
    probe.src = url;
  };

  // 하이드레이션 전에 이미 다 불러온 이미지는 load 이벤트를 놓친다.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) check(img);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 붙을 때만 본다
  }, []);

  return (
    <img
      ref={ref}
      src={thumbUrl(id, 0)}
      srcSet={thumbSrcSet(id, level)}
      sizes={sizes}
      alt=""
      loading="lazy"
      decoding="async"
      // 회색 기본 이미지나 깨진 아이콘이 보이지 않게, 제대로 불러온 뒤에만 보인다.
      style={shown ? undefined : { visibility: "hidden" }}
      onLoad={(e) => check(e.currentTarget)}
      onError={(e) => fail(e.currentTarget.currentSrc || e.currentTarget.src)}
    />
  );
}
