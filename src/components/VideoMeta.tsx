import { compactNumber, formatViews, timeAgo } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Video } from "@/lib/types";
import { PlayOutlineIcon } from "./Icons";

/**
 * YouTube 앱 카드의 한 줄 메타: "채널 ▷ 13만 10시간 전".
 * 넘치면 채널 이름만 말줄임하고 조회수·시간은 그대로 둔다. 화면 읽기에는 "채널, 조회수 13만회, 10시간 전"으로 읽힌다.
 */
export default function VideoMeta({ video, className }: { video: Video; className: string }) {
  useT(); // 언어가 바뀌면 다시 그린다
  const ago = timeAgo(video.publishedAt);
  const spoken = [video.channelTitle, formatViews(video.views), ago].filter(Boolean).join(", ");
  return (
    <div className={`video-meta ${className}`}>
      <span className="video-meta-channel" aria-hidden>{video.channelTitle}</span>
      {video.views != null && (
        <span className="video-meta-views" aria-hidden>
          <PlayOutlineIcon size={16} />
          {compactNumber(video.views)}
        </span>
      )}
      <span className="video-meta-time" aria-hidden>{ago}</span>
      <span className="sr-only">{spoken}</span>
    </div>
  );
}
