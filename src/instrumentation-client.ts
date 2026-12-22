// 브라우저 쪽 Sentry. Session Replay·성능 추적·접속 집계 없이 오류만 보낸다.
import * as Sentry from "@sentry/nextjs";
import { browserIntegrations, sentryOptions } from "@/lib/sentry";

Sentry.init({ ...sentryOptions, integrations: browserIntegrations, sendClientReports: false });
