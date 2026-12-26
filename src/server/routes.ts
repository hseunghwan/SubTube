// /api 경로와 처리 모듈. src/server/api/<경로>/route.ts 하나가 경로 하나다(예전 Next app 라우트와 같은 파일 구조).
// 새 라우트를 만들면 여기에 한 줄 더한다. 빠뜨리면 src/server/routes.test.ts 가 실패한다.
import * as r_api_account from "./api/account/route";
import * as r_api_auth_app_exchange from "./api/auth/app-exchange/route";
import * as r_api_auth_callback from "./api/auth/callback/route";
import * as r_api_auth_login from "./api/auth/login/route";
import * as r_api_auth_logout from "./api/auth/logout/route";
import * as r_api_channels_extra from "./api/channels/extra/route";
import * as r_api_channels_share from "./api/channels/share/route";
import * as r_api_channels from "./api/channels/route";
import * as r_api_feed from "./api/feed/route";
import * as r_api_milestone from "./api/milestone/route";
import * as r_api_pinned from "./api/pinned/route";
import * as r_api_playlists_item from "./api/playlists/item/route";
import * as r_api_playlists from "./api/playlists/route";
import * as r_api_rating from "./api/rating/route";
import * as r_api_search_history from "./api/search-history/route";
import * as r_api_search from "./api/search/route";
import * as r_api_selection from "./api/selection/route";
import * as r_api_settings from "./api/settings/route";
import * as r_api_status from "./api/status/route";
import * as r_api_watch_later from "./api/watch-later/route";

export type Handler = (req: Request) => Response | Promise<Response>;
export type Route = Partial<Record<"GET" | "POST" | "PUT" | "DELETE", Handler>>;

export const routes: ReadonlyMap<string, Route> = new Map<string, Route>([
  ["/api/account", r_api_account],
  ["/api/auth/app-exchange", r_api_auth_app_exchange],
  ["/api/auth/callback", r_api_auth_callback],
  ["/api/auth/login", r_api_auth_login],
  ["/api/auth/logout", r_api_auth_logout],
  ["/api/channels/extra", r_api_channels_extra],
  ["/api/channels/share", r_api_channels_share],
  ["/api/channels", r_api_channels],
  ["/api/feed", r_api_feed],
  ["/api/milestone", r_api_milestone],
  ["/api/pinned", r_api_pinned],
  ["/api/playlists/item", r_api_playlists_item],
  ["/api/playlists", r_api_playlists],
  ["/api/rating", r_api_rating],
  ["/api/search-history", r_api_search_history],
  ["/api/search", r_api_search],
  ["/api/selection", r_api_selection],
  ["/api/settings", r_api_settings],
  ["/api/status", r_api_status],
  ["/api/watch-later", r_api_watch_later],
]);
