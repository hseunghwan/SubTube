import LegalDoc from "@/components/LegalDoc";

// 탭 제목은 LegalDoc 이 화면 언어에 맞춰 그린다.
export const metadata = { title: null };

const TITLE = { ko: "개인정보처리방침", en: "Privacy Policy" };

// OAuth 심사용 개인정보처리방침. YouTube API Services 개발자 정책이 요구하는 항목(사용·저장·공유·삭제)을 담는다.
// 한국어판과 영어판의 내용은 같아야 한다. 한쪽을 고치면 다른 쪽도 고친다.
export default function PrivacyPage() {
  return <LegalDoc title={TITLE} ko={<PrivacyKo />} en={<PrivacyEn />} />;
}

const ext = { target: "_blank", rel: "noreferrer" } as const;

function PrivacyKo() {
  return (
    <>
      <h1>개인정보처리방침</h1>
      <p className="byline">SubTube (subtube.cycle1223.com) · <span>시행일 2026-12-26</span></p>

      <p>
        SubTube는 YouTube API Services를 사용합니다. SubTube를 사용하면{" "}
        <a href="https://www.youtube.com/t/terms" {...ext}>YouTube 서비스 약관</a>에 동의하게 되며, Google의 정보 처리는{" "}
        <a href="https://policies.google.com/privacy" {...ext}>Google 개인정보처리방침</a>을 따릅니다.
      </p>

      <h2>1. 요청하는 권한</h2>
      <ul>
        <li>
          <b>openid, email</b>: 로그인한 계정의 Google 계정 ID와 이메일. 로그인과 계정 관리에 씁니다. 계정 ID는 요청 기록(2절)의 사용자 표시를 만드는 데도 쓰고,
          이메일은 삭제 요청을 처리하거나 사고를 알릴 때도 씁니다.
        </li>
        <li>
          <b>https://www.googleapis.com/auth/youtube.force-ssl</b>: 아래 일에만 씁니다.
          <ul>
            <li>
              읽기: 내 구독 채널 목록(subscriptions.list mine=true), 내 채널과 직접 추가한 채널의 이름·썸네일(channels.list), 피드 영상의
              길이·조회수·좋아요 수·라이브 여부와 SubTube로 공유한 영상의 채널 ID와 이름(videos.list), 시청 화면에 보여 줄 채널 주인의 댓글(commentThreads.list), 내 재생목록(playlists.list)과 그
              안에 영상이 들어 있는지(playlistItems.list), 내 좋아요 상태(videos.getRating).
            </li>
            <li>
              쓰기(내가 버튼을 누를 때만): 그 영상의 좋아요·싫어요·평가 취소(videos.rate), 그 영상을 재생목록에 넣기·빼기(playlistItems.insert/delete), 내가
              이름을 정한 재생목록 만들기(playlists.insert). &lsquo;나중에 볼&rsquo;에 처음 저장할 때는 같은 이름의 비공개 재생목록을 만듭니다.
            </li>
            <li>
              하지 않는 일: 영상·댓글·자막을 올리거나 고치거나 지우지 않고, 구독을 바꾸지 않으며, 사용자가 누르지 않은 쓰기는
              하지 않습니다.
            </li>
          </ul>
        </li>
      </ul>

      <h2>2. 저장하는 정보</h2>
      <p>로그인하면 서버에 계정마다 파일을 하나씩 만들어(아래에서 &lsquo;계정 파일&rsquo;) 다음을 저장합니다.</p>
      <ul>
        <li>Google 계정 ID와 이메일</li>
        <li>OAuth 액세스 토큰·리프레시 토큰</li>
        <li>구독 채널 목록(채널 ID, 이름, 썸네일 URL)</li>
        <li>내 YouTube 채널 썸네일 URL(상단 프로필 사진, channels.list mine=true)</li>
        <li>피드에 넣기로 고른 채널 ID, 화면 설정</li>
        <li>구독하지 않고 직접 추가한 채널(채널 ID, 이름, 썸네일 URL)</li>
        <li>피드 검색창에 입력한 최근 검색어(최대 30개, 개별 삭제 가능)</li>
        <li>SubTube에서 누른 좋아요·싫어요(영상 ID와 평가, 최근 500개). 버튼 상태를 보여 주는 데 씁니다.</li>
        <li>&lsquo;나중에 볼&rsquo; 영상을 넣는 내 YouTube 재생목록의 ID</li>
        <li>처음 채널을 고른 것과 처음 재생한 것을 이용 통계(5절)로 이미 보냈는지 나타내는 표시</li>
      </ul>
      <p>서비스를 운영하면서 다음 기록도 서버에 남깁니다.</p>
      <ul>
        <li>
          <b>요청 기록</b>: 요청한 시각, 요청 방식과 페이지 경로(검색어나 영상 ID가 들어가는 물음표 뒤쪽은 뺌), 응답 상태와 걸린 시간, 국가, 웹·안드로이드 앱·봇 구분, 봇이면 그
          이름과 확인 결과, 사용한 YouTube API 할당량, 로그인한 사용자를 구분하는 표시. 이 표시는 Google 계정 ID를 비밀값과 함께 해시한
          값의 일부라서 기록만으로는 누구인지 알 수 없지만, 같은 사용자의 요청은 서로 이어집니다. 장애를 찾고 이용량을 살피는
          데 씁니다.
        </li>
        <li>
          <b>서버 로그</b>: 오류 내용과, 검색한 채널·낱말·결과의 수와 걸린 시간 같은 진단 정보. 검색어 자체는 진단 정보에 넣지 않습니다. 서버가 응답하지 못한 요청은 주소가 그대로 남을 수
          있고, 그 안에
          영상 ID나 검색어가 들어 있을 수 있습니다. 이메일 인증이 끝나지 않았거나 허용되지 않은 계정의 로그인을 거부하면 그 이메일이 남습니다.
        </li>
        <li>
          IP 주소는 요청 기록에 남기지 않습니다. SubTube 서버는 IP 주소를 봇인지 확인하는 데 쓰고, 봇이라고 밝힌 요청의 확인 결과는 IP 주소와 함께 메모리에만 두고 최대 6시간 다시 씁니다.
        </li>
      </ul>
      <p>
        이 정보는 다른 사용자에게 보이지 않습니다. 판매하지 않고 광고나 AI 학습에도 쓰지 않습니다. 서비스를 운영하려고 맡기는
        업체는 8절에, 오류 보고와 이용 통계로 나가는 정보는 4절과 5절에 적었습니다.
      </p>
      <p>
        피드와 검색에 쓰는 공개 영상 정보(제목, 설명, 올린 날짜, 길이, 조회수 등)는 채널의 공개 RSS와 YouTube API에서 받아 서버에
        캐시합니다. 30일이 지난 항목은 쓰지 않고 정기적으로 정리합니다. 모든 사용자가 함께 쓰는 캐시라서 파일에는 누가 어떤 채널을 골랐는지 담지 않습니다.
      </p>
      <p>
        Google API에서 받은 정보의 사용과 다른 앱으로의 전송은{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" {...ext}>
          Google API 서비스 사용자 데이터 정책
        </a>
        (Limited Use 요건 포함)를 따릅니다.
      </p>

      <h2>3. 데이터 보호</h2>
      <p>OAuth 토큰과 이메일 같은 민감한 정보는 다음과 같이 보호합니다.</p>
      <ul>
        <li>
          <b>전송 중 암호화</b>: 브라우저·앱과 서버 사이의 통신은 HTTPS(TLS)와 암호화된 Cloudflare Tunnel을 거칩니다. 웹 서버는 로컬
          주소(127.0.0.1)에서만 듣고 외부에 직접 열려 있지 않습니다. Google API 호출도 모두 HTTPS 입니다.
        </li>
        <li>
          <b>저장 시 암호화</b>: OAuth 토큰은 SubTube가 AES-256-GCM으로 암호화해 저장합니다. 이메일을 비롯한 나머지 정보는 따로
          암호화하지 않으며, Oracle Cloud가 디스크 전체에 적용하는 암호화(AES-256)와 아래 접근 제한으로 보호합니다.
        </li>
        <li>
          <b>접근 제한</b>: 계정 파일은 서버 프로세스 계정만 읽을 수 있고(파일 권한 600, 폴더 700), 서버에는 운영자만 접속합니다.
          운영자는 장애 대응이나 사용자의 삭제 요청 처리 외에는 계정 파일을 열람하지 않습니다. 2절의 요청 기록은 운영자용 화면에서
          봅니다.
        </li>
        <li>
          <b>토큰은 서버에만</b>: OAuth 토큰은 서버에서만 쓰고 브라우저나 앱으로 보내지 않으며 로그에 남기지 않습니다. 로그인할 때는
          무작위 state 값으로 요청 위조를 막습니다.
        </li>
        <li>
          <b>세션 보호</b>: 로그인 세션 쿠키는 HMAC-SHA256으로 서명되어 변조됐는지 확인할 수 있고, HttpOnly·Secure·SameSite=Lax로
          설정됩니다.
        </li>
        <li>
          <b>연결 해제</b>: 연결을 해제하면 Google에 토큰 철회를 요청하고 계정 파일을 바로 지웁니다. 백업 사본이
          지워지는 기간은 7절에 적었습니다.
        </li>
        <li>
          <b>사고 대응</b>: 데이터 유출이 확인되면 해당 토큰을 즉시 철회하고, 영향을 받은 사용자에게 지체 없이 이메일로 알립니다.
        </li>
      </ul>

      <h2>4. 오류 보고</h2>
      <p>
        서비스에 오류가 나거나 안드로이드 앱이 비정상 종료되거나 응답을 멈추면, 고치기 위해 오류 보고를 오류 모니터링 서비스 Sentry(Functional
        Software, Inc., 미국,{" "}
        <a href="https://sentry.io/privacy/" {...ext}>
          Sentry 개인정보처리방침
        </a>
        )로 보냅니다. 보고에는 다음이 담깁니다.
      </p>
      <ul>
        <li>오류 메시지, 오류가 난 코드 위치(스택 트레이스), 앱·브라우저·운영체제 버전</li>
        <li>웹 화면에서는 오류가 난 페이지의 주소. 영상·채널 ID나 검색어가 들어갈 수 있는 물음표 뒤쪽은 보내기 전에
          지웁니다.</li>
        <li>언어와 시간대</li>
        <li>안드로이드 앱에서는 기기 모델, 화면, 메모리·저장 공간, 배터리, 네트워크 종류, 부팅 시각 같은 기기 상태와 오류 직전의 앱 화면 전환·기기 상태 변화</li>
        <li>
          안드로이드 앱 1.0.4까지의 버전에서는 설치할 때마다 새로 만들어지는 무작위 설치 ID. 그 뒤에 나오는 버전은 보내지 않지만,
          앱을 업데이트하기 전까지는 계속 보내며 이미 보낸 ID는 오류 보고의 보관 기간 동안 남습니다. 같은 설치에서 난 오류를 묶는 데 쓰이며 Google 계정과
          연결하지 않습니다. 앱을 삭제하거나 앱 데이터를 지우면 기기에서 없어집니다.
        </li>
      </ul>
      <p>
        웹 화면의 오류 보고에는 오류 직전의 조작 기록(누른 버튼과 링크, 페이지 이동, 검색)을 붙이지 않습니다. 계정 정보
        항목과 쿠키는 보내기 전에 지우고, 오류 메시지 등에 섞인 이메일과 OAuth 토큰은 자동 필터로 가립니다. 화면 캡처는 넣지 않고, IP 주소는 Sentry에 저장하지
        않게 설정했습니다. 오류 보고는 문제를 고치는 데만 쓰고 광고·추적에 쓰지 않으며, Sentry의 보관 기간(최대 90일)이 지나면
        지워집니다.
      </p>

      <h2>5. 이용 통계(Google Analytics)</h2>
      <p>
        어떤 화면이 쓰이고 어느 단계에서 이용을 그만두는지 알기 위해 Google Analytics(Google LLC, 미국,{" "}
        <a href="https://policies.google.com/technologies/partner-sites" {...ext}>
          Google의 사이트·앱 데이터 사용 안내
        </a>
        )를 씁니다. cycle1223.com과 같은 Google Analytics 속성을 쓰므로 두 사이트를 오가는 방문은 한 방문자로 집계됩니다.
        Google Analytics가 모으는 것은 다음과 같습니다.
      </p>
      <ul>
        <li>
          본 페이지의 제목과 주소, 들어온 경로(유입 사이트, 링크의 utm 캠페인 값). 주소에 든 영상 ID와 검색어는 보내기 전에 지웁니다.
        </li>
        <li>페이지에 머문 시간, 끝 가까이 내렸는지, 누른 외부 링크와 내려받은 파일의 주소, 입력 양식을 썼는지(입력한 내용은 제외)</li>
        <li>
          정해진 이름의 사용 이벤트: 로그인 버튼 누름, 가입·로그인 완료, 처음 채널을 고름, 동영상 재생(어느 화면에서 재생했는지와
          처음 재생인지만). 고른 채널 수 같은 개수는 보내지만 채널 이름·영상 제목·영상 ID·검색어는 보내지 않습니다.
        </li>
        <li>기기 종류, 운영체제, 브라우저, 화면 크기, 언어, 웹·홈 화면 앱·안드로이드 앱 중 어디서 쓰는지</li>
        <li>IP 주소로 추정한 대략적인 위치(국가·도시). Google Analytics는 위치를 정한 뒤 IP 주소를 저장하지 않습니다.</li>
        <li>
          브라우저 쿠키(_ga, _ga_*)에 저장되는 무작위 식별자. 같은 브라우저의 방문을 이어 보는 데만 쓰이며 계정과 연결하지
          않습니다.
        </li>
      </ul>
      <p>
        이메일, 이름, Google 계정 ID, OAuth 토큰, 구독 목록, 고른 채널, 검색어 같은 계정 내용은 Google Analytics로 보내지
        않습니다. 통계는 서비스를 고치는 데만 쓰고 광고에 쓰지 않으며, Google 신호는 켜지 않았고 SubTube가 보내는 통계는 광고 개인화에 쓰이지 않게 설정했습니다. Google
        Analytics는 이벤트 단위 데이터를 2개월, 사용자 단위 데이터를 마지막 방문부터 14개월 보관한 뒤 지웁니다. 개인을 구분하지 않는 집계 보고서에는 이 기간이 적용되지 않습니다. 원하지
        않으면{" "}
        <a href="https://tools.google.com/dlpage/gaoptout" {...ext}>
          Google Analytics 차단 브라우저 부가기능
        </a>
        을 설치하세요. 그래도 SubTube는 그대로 쓸 수 있습니다. 이 사이트의 쿠키를 모두 차단하면 로그인할 수 없습니다.
      </p>

      <h2>6. 쿠키</h2>
      <p>
        로그인 상태를 유지하는 서명된 세션 쿠키(계정 ID와 이메일이 들어 있고 최대 180일 유지)와, 5절의 Google Analytics 쿠키(_ga, _ga_*)를 씁니다. 로그인하는 동안에는
        로그인 요청과 들어온 경로(utm)를 확인하는 쿠키가 최대 10분, 로그인 완료를 통계에 알리는 쿠키가 최대 5분 동안 생겼다 지워집니다. 광고 쿠키는 없습니다. 지금 검색어는 열린 탭에,
        언어·테마·메뉴 설정은 이 브라우저에 저장합니다. 재생에는 YouTube 임베드 플레이어가
        쓰이며 그 쿠키는 YouTube 정책을 따릅니다. 플레이어와 썸네일은 브라우저가 Google 서버에서 직접 받으므로 이때 IP 주소 같은
        접속 정보가 Google에 전달됩니다.
      </p>

      <h2>7. 보관 기간과 삭제</h2>
      <p>
        계정 파일은 계정을 연결해 두는 동안 보관합니다. 아래 방법으로 언제든 지울 수 있고, 연결을 해제하거나 권한을 철회한 때부터
        7일 안에 계정 파일과 백업 사본을 모두 지웁니다.
      </p>
      <ul>
        <li>
          <b>앱에서 바로 삭제</b>: 오른쪽 위 계정 메뉴 → &lsquo;연결 해제 및 데이터 삭제&rsquo;. Google에 토큰 철회를 요청하고, 서버의 계정 파일(2절의 첫 번째 목록
          전체)을 바로 지운 뒤 로그아웃합니다. Google 쪽 연결이 끊겼는지는 아래 Google 연결 관리에서 확인할 수 있습니다. YouTube 계정에 남긴 좋아요·재생목록은 YouTube의
          데이터라
          그대로 남습니다.
        </li>
        <li>
          <b>Google에서 권한 철회</b>:{" "}
          <a href="https://myaccount.google.com/connections" {...ext}>
            Google 계정의 외부 앱 연결 관리
          </a>
          에서 SubTube의 접근을 철회할 수 있습니다. 서버는 저장된 토큰이 아직 유효한지 약 12시간마다 Google에 확인합니다. Google이 토큰을 거부하면
          로그아웃된 상태로 바꾸고, 3일 뒤 다시 확인해 여전히 거부되면 계정 파일을 지웁니다. 계정 파일은 철회한 때부터 보통 4일
          안에 지워집니다. 통신 오류로 확인하지 못하면 지우지 않고 다시 확인합니다. 토큰은 오래 쓰지 않는 등 철회가 아닌 이유로도
          만료될 수 있어서 3일을 기다리며, 그 안에 다시 로그인하면 그대로 이어 쓸 수 있습니다. 바로 지우려면 권한을 철회하는 대신 위
          앱 메뉴를 쓰세요. 이미 철회했다면 아래 이메일로 요청할 수 있습니다.
        </li>
        <li>
          <b>이메일 요청</b>: 아래 이메일로 로그인한 Google 계정 이메일을 적어 요청하면, 요청을 받은 때부터 7일 안에 계정
          파일과 백업 사본을 지우고 회신합니다.
        </li>
      </ul>
      <p>삭제한 뒤에도 남는 것과 그 기간은 다음과 같습니다.</p>
      <ul>
        <li>
          <b>백업</b>: 장애에 대비해 계정 파일을 매일 같은 서버에 백업합니다. 백업은 만든 지 최대 6일 안에 지워지므로, 삭제한 데이터도
          그때까지 백업에 남습니다. 요청 기록은 백업하지 않습니다.
        </li>
        <li>
          <b>요청 기록</b>: 기록된 지 약 30일(최대 32일) 뒤 지웁니다. 계정을 삭제하면 그 계정의 기록에서 사용자를 구분하는 표시를
          지웁니다. 지우지 못하면 몇 시간마다 다시 시도합니다. 시각, 경로 같은 나머지 기록은 위 기간 동안 남습니다.
        </li>
        <li>
          <b>서버 로그</b>: 보관 기간을 따로 정하지 않았으며, 저장 용량 한도에 이르면 오래된 것부터 지워집니다.
        </li>
        <li>
          <b>서버 메모리</b>: 재생목록과 그 안에 영상이 들어 있는지, 공개 영상 정보를 받을 때 쓰는 계정과 채널의 연결을 메모리에 잠시
          둡니다. 재생목록은 10분, 영상 포함 여부는 최대 7일 다시 씁니다. 계정을 삭제하면 함께 지우고,
          삭제하는 순간 처리 중이던 요청이 남긴 값은 약 한 시간 안에 지웁니다.
        </li>
        <li>
          <b>오류 보고와 이용 통계</b>: 계정과 연결되어 있지 않아 계정을 지울 때 함께 지울 수 없고, 4절과 5절의 기간이 지나면
          지워집니다.
        </li>
      </ul>
      <p>저장한 구독 목록은 사용자가 다시 가져오기를 누르거나, 30일이 지난 뒤 채널 목록을 열면 새로 받습니다.</p>

      <h2>8. 처리를 맡기는 업체</h2>
      <p>SubTube를 운영하기 위해 다음 업체의 서비스를 씁니다.</p>
      <ul>
        <li>
          <b>Oracle Cloud</b>(일본 도쿄): 서버 운영. 2절의 저장 정보와 기록, 7절의 백업이 이곳에 있습니다.
        </li>
        <li>
          <b>Cloudflare, Inc.</b>(미국, 전 세계 네트워크): 브라우저·앱과 서버 사이의 통신 전달. IP 주소를 포함한 접속 정보와 주고받는
          내용이 이 업체를 거칩니다.
        </li>
        <li>
          <b>Functional Software, Inc.</b>(Sentry, 미국): 오류 보고(4절).
        </li>
        <li>
          <b>Google LLC</b>(미국): 로그인과 YouTube API(1절), 이용 통계(5절), 플레이어와 썸네일(6절).
        </li>
      </ul>

      <h2>9. 변경 안내</h2>
      <p>
        2026-12-26: SubTube로 공유한 영상의 채널을 피드에 추가할 때 조회하는 채널 ID와 이름을 1절에 명시했습니다. Android 앱
        1.0.5부터는 오류 보고에 설치 ID를 보내지 않습니다.
      </p>
      <p>
        2026-12-22: 연결을 해제한 뒤 계정 파일과 백업 사본을 모두 지우는 기간을 7일 안으로 줄이고, Google에서 권한만 철회해도
        계정 파일을 지우도록 바꿨습니다. 웹의 오류 보고에서 직전 조작 기록과 주소의 영상 ID·검색어를 뺐습니다. 이전 서버에 남아 있던 계정 파일 사본은
        2026-12-22에 지웠습니다.
      </p>
      <p>
        2026-12-22: 좋아요·싫어요 기록, &lsquo;나중에 볼&rsquo; 재생목록 ID, 요청 기록, 서버 로그, 오류 보고에 담기는 정보, 이용 통계
        항목, 삭제 뒤 남는 기간, 처리를 맡기는 업체를 자세히 적었습니다. 2026-12-16에 옮긴 서버의 위치와 암호화 방식, 영상 정보의
        캐시 기간도 바로잡았습니다.
      </p>

      <h2>10. 연락처</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </>
  );
}

function PrivacyEn() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="byline">SubTube (subtube.cycle1223.com) · <span>Effective 2026-12-26</span></p>

      <p>
        SubTube uses YouTube API Services. By using SubTube you agree to the{" "}
        <a href="https://www.youtube.com/t/terms" {...ext}>YouTube Terms of Service</a>, and Google&apos;s handling of your
        information is governed by the <a href="https://policies.google.com/privacy" {...ext}>Google Privacy Policy</a>.
      </p>

      <h2>1. Scopes we request</h2>
      <ul>
        <li>
          <b>openid, email</b>: Your Google account ID and email, used for sign-in and account management. We also
          use the ID to make the user tag in request records (section 2), and the email to handle deletion requests
          and to notify you of incidents.
        </li>
        <li>
          <b>https://www.googleapis.com/auth/youtube.force-ssl</b>: Used only for the following.
          <ul>
            <li>
              Reading: your subscriptions, the names and thumbnails of your own channel and of channels you add, the
              duration, view count, like count and live status of videos in the feed, the channel ID and name for a video you
              share with SubTube, the channel owner&apos;s comment shown on the watch page, your playlists and whether a
              video is in them, and your rating of a video.
            </li>
            <li>
              Writing, only when you tap the button: like, dislike or clear your rating of that video, add it to or
              remove it from a playlist, or create a playlist you name. The first time you save to &ldquo;Watch
              later&rdquo;, SubTube creates a private playlist for it.
            </li>
            <li>
              SubTube never uploads, edits or deletes videos, comments or captions, never changes your subscriptions, and
              never writes anything you did not tap.
            </li>
          </ul>
        </li>
      </ul>

      <h2>2. Data we store</h2>
      <p>When you sign in, we create one file for your account on the server (your &ldquo;account file&rdquo;) and
      store the following in it.</p>
      <ul>
        <li>Your Google account ID and email</li>
        <li>OAuth access and refresh tokens</li>
        <li>Your subscription list (channel ID, title, thumbnail URL)</li>
        <li>Your own channel&apos;s thumbnail URL, shown as your profile picture</li>
        <li>The channel IDs you picked and your display settings</li>
        <li>Channels you added without subscribing (channel ID, title, thumbnail URL)</li>
        <li>Your recent feed searches (up to 30, each can be deleted)</li>
        <li>
          Likes and dislikes you made in SubTube (video ID and rating, the latest 500), used to show the state of the
          buttons
        </li>
        <li>The ID of the playlist on your YouTube account that SubTube uses for &ldquo;Watch later&rdquo;</li>
        <li>
          A marker of whether your first channel pick and first play have already been counted in the usage statistics
          (section 5)
        </li>
      </ul>
      <p>We also keep these records on the server to run the service.</p>
      <ul>
        <li>
          <b>Request records</b>: the time, method and page path of each request (without the part after the question
          mark, where searches and video IDs go), the response status and duration, country, whether it came from the
          web, the Android app or a bot, the bot&apos;s name and check result if it is one, the YouTube
          API quota it used, and a tag that tells signed-in users apart. The tag is part of a hash of your Google account
          ID and a secret value, so the records alone do not show who you are, but requests from the same user can be
          linked to each other. We use these records to find problems and to see how much the service is used.
        </li>
        <li>
          <b>Server logs</b>: errors, and diagnostic details such as how many channels, words and results a search
          involved and how long it took. The search itself is not part of these details. If the server fails to
          answer a request, its address may be logged as is, and it may contain a video ID or a search. If we refuse a
          sign-in because the account&apos;s email is not verified or the account is not allowed, that email is logged.
        </li>
        <li>
          IP addresses are not kept in the request records. The SubTube server uses them to check whether a request
          came from a bot. For requests that identify themselves as bots, the result is held with the IP address in
          memory only and reused for up to 6 hours.
        </li>
      </ul>
      <p>
        This data is never shown to other users, sold, or used for advertising or model training. Section 8 lists the
        companies we rely on to run the service, and sections 4 and 5 describe what error reports and usage statistics
        contain.
      </p>
      <p>
        Public video information used for the feed and search (such as title, description, upload date, duration and view
        count) comes from the channels&apos; public RSS feeds and the YouTube API. We cache it on the server. Entries
        older than 30 days are not used and are cleaned up regularly. All users share this cache, and its files do
        not record who picked which channel.
      </p>
      <p>
        SubTube&apos;s use and transfer of information received from Google APIs adheres to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" {...ext}>
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements.
      </p>

      <h2>3. How we protect your data</h2>
      <p>We protect sensitive data such as OAuth tokens and your email address as follows.</p>
      <ul>
        <li>
          <b>Encryption in transit</b>: traffic between your browser or app and the server goes over HTTPS (TLS) and an
          encrypted Cloudflare Tunnel. The web server listens only on 127.0.0.1 and is not directly open to the
          internet. All
          Google API calls use HTTPS.
        </li>
        <li>
          <b>Encryption at rest</b>: SubTube encrypts OAuth tokens with AES-256-GCM before storing them. Your email
          and the
          other data are not encrypted separately; they are protected by the encryption Oracle Cloud applies to the whole
          disk (AES-256) and by the access control below.
        </li>
        <li>
          <b>Access control</b>: account files are readable only by the server process account (file mode 600, folder
          700),
          and only the operator can sign in to the server. The operator does not look at account files except to fix
          a problem
          or to handle a deletion request. The operator views the request records in section 2 on an operator-only page.
        </li>
        <li>
          <b>Tokens stay on the server</b>: OAuth tokens are used only on the server, never sent to the browser or app,
          and never written to logs. Sign-in uses a random state value to prevent request forgery.
        </li>
        <li>
          <b>Session protection</b>: the session cookie is signed with HMAC-SHA256 so that tampering can be detected,
          and is set
          HttpOnly, Secure and SameSite=Lax.
        </li>
        <li>
          <b>Disconnecting</b>: when you disconnect, we ask Google to revoke the token and delete your account file
          right away.
          See section 7 for how long backup copies remain.
        </li>
        <li>
          <b>Incident response</b>: if a data breach is found, we revoke the affected tokens right away and notify
          affected users by email without undue delay.
        </li>
      </ul>

      <h2>4. Error reports</h2>
      <p>
        When an error occurs in the service, or the Android app crashes or stops responding, an error report is sent
        to the error-monitoring
        service <a href="https://sentry.io/privacy/" {...ext}>Sentry</a> (Functional Software, Inc., USA) so we can fix
        it. A report contains:
      </p>
      <ul>
        <li>
          The error message, where in the code it happened (stack trace), and app, browser and operating system
          versions
        </li>
        <li>
          On the web pages, the address of the page where the error happened. The part after the question mark, which may
          contain video or channel IDs or searches, is removed before sending.
        </li>
        <li>Language and time zone</li>
        <li>
          In the Android app, device details such as model, screen, memory and storage, battery, network type and
          boot time, and the app screen changes and device state changes just before the error
        </li>
        <li>
          In Android app versions up to 1.0.4, a random installation ID created anew for each installation. Versions
          released after that do not send it, but the app keeps sending it until you update, and IDs already sent remain for
          the error report retention period. It groups errors from the same
          installation and is not linked to your Google account. Uninstalling the app or clearing its data removes it
          from the device.
        </li>
      </ul>
      <p>
        Error reports from the web pages do not include a history of what you did just before the error, such as the buttons and
        links you used, the pages you opened or your searches. Account fields and cookies are removed before sending, and an automatic filter masks emails and OAuth tokens
        that appear in error messages and similar text. Screenshots are not included, and Sentry is set not to store
        IP addresses. Error reports are used only to fix problems, never for
        advertising or tracking, and are deleted after Sentry&apos;s retention period (at most 90 days).
      </p>

      <h2>5. Usage statistics (Google Analytics)</h2>
      <p>
        We use <a href="https://policies.google.com/technologies/partner-sites" {...ext}>Google Analytics</a> (Google LLC,
        USA) to learn which screens are used and where people stop. SubTube shares one Google Analytics property with
        cycle1223.com, so a visit that moves between the two sites counts as one visitor. Google Analytics collects:
      </p>
      <ul>
        <li>
          The titles and addresses of the pages you view and how you arrived (referring site and the link&apos;s utm
          campaign values).
          Video IDs and searches in an address are removed before sending.
        </li>
        <li>
          How long you stayed on a page, whether you scrolled near its end, the addresses of outside links you
          followed and files you downloaded, and whether you used a form (not what you typed)
        </li>
        <li>
          Fixed usage events: tapping the sign-in button, finishing sign-up or sign-in, picking channels for the first
          time, and playing a video (only which screen it played in and whether it was your first play). Counts such as
          how many channels you picked are sent; channel names, video titles, video IDs and searches are not.
        </li>
        <li>
          Device type, operating system, browser, screen size, language, and whether you use the website, the home-screen
          app or the Android app
        </li>
        <li>
          Approximate location (country, city) derived from your IP address. Google Analytics does not store the IP
          address after deriving it.
        </li>
        <li>
          A random identifier stored in browser cookies (_ga, _ga_*), used only to connect visits from the same browser
          and never linked to your account.
        </li>
      </ul>
      <p>
        Your email, name, Google account ID, OAuth tokens, subscription list, picked channels, searches and other account
        content are never sent to Google Analytics. The statistics are used only to improve the service, never for
        advertising. Google signals are off, and the statistics SubTube sends are set not to be used for ad
        personalization. Google Analytics keeps event-level data for 2
        months and user-level data for 14 months after your last visit, then deletes it. These periods do not apply
        to aggregated reports that do not identify individuals. To opt out, install the{" "}
        <a href="https://tools.google.com/dlpage/gaoptout" {...ext}>
          Google Analytics Opt-out Browser Add-on
        </a>
        . SubTube keeps working with it. If you block all cookies for this site, you cannot sign in.
      </p>

      <h2>6. Cookies</h2>
      <p>
        A signed session cookie keeps you signed in (it contains your account ID and email and lasts up to 180 days),
        and Google Analytics sets the cookies described in section 5 (_ga,
        _ga_*). While you sign in, cookies that check the sign-in request and how you arrived (utm) exist for up to
        10 minutes, and one that reports the completed sign-in to the statistics for up to 5 minutes. No advertising
        cookies. Your current search is kept in the open tab, and your language, theme and menu settings in this
        browser. The YouTube embedded player sets its own cookies under YouTube&apos;s
        policy. Your browser loads the player and thumbnails directly from Google&apos;s servers, so Google receives
        connection
        information such as your IP address.
      </p>

      <h2>7. Retention and deletion</h2>
      <p>
        We keep your account file while your account is connected. You can delete it at any time in any of these
        ways. We delete your account file and all of its backup copies within 7 days after you disconnect or revoke access.
      </p>
      <ul>
        <li>
          <b>In the app</b>: account menu → &ldquo;Disconnect and delete data&rdquo;. This asks Google to revoke the
          token, deletes your account file on our server right away (everything in the first list in section 2) and
          signs you out. You can check that the connection is gone on Google&apos;s connections page below. Likes and
          playlists you made on YouTube stay on YouTube.
        </li>
        <li>
          <b>From Google</b>: revoke SubTube&apos;s access in your Google Account&apos;s{" "}
          <a href="https://myaccount.google.com/connections" {...ext}>
            third-party connections
          </a>
          . About every 12 hours our server asks Google whether each stored token is still valid. If Google rejects the
          token, we treat you as signed out, check again after 3 days, and delete your account file if the token is still
          rejected. Your account file is usually deleted within 4 days after you revoke access. If a connection error
          keeps us from checking, we delete nothing and try again. We wait 3 days because a token can also expire for other
          reasons, such as long disuse; if you sign in again within that time, you can carry on as before. To delete your
          account file right away, use the in-app option above instead of revoking access. If you have already revoked
          it, you can email us as described below.
        </li>
        <li>
          <b>By email</b>: write to the address below with the Google account email you signed in with. We delete that
          account&apos;s file and its backup copies within 7 days after we receive your request, and confirm by reply.
        </li>
      </ul>
      <p>The following remains after deletion, for the periods shown.</p>
      <ul>
        <li>
          <b>Backups</b>: every day we back up account files on the same server in case of failure. Each backup is deleted
          within 6 days of being made, so data you deleted stays in backups until then. Request records are not backed
          up.
        </li>
        <li>
          <b>Request records</b>: deleted about 30 days (at most 32) after they are made. When your account is deleted,
          we remove the user tag from its records. If that fails, we try again every few hours. The rest of each record, such
          as the time and path, remains for the period above.
        </li>
        <li>
          <b>Server logs</b>: we have not set a retention period. The oldest entries are deleted when the logs reach their
          size limit.
        </li>
        <li>
          <b>Server memory</b>: your playlists, whether a video is in them, and which account to use when fetching a
          channel&apos;s
          public video information are held in memory for a while. We reuse playlists for 10 minutes and whether a
          video is in
          them for up to 7 days. We clear them when your account is deleted;
          anything left by a request in progress at that moment is cleared within about an hour.
        </li>
        <li>
          <b>Error reports and usage statistics</b>: these are not linked to your account, so we cannot delete them
          together
          with it. They are deleted after the periods in sections 4 and 5.
        </li>
      </ul>
      <p>
        Your stored subscription list is fetched again when you ask for it, or when you open the channel list after
        30 days.
      </p>

      <h2>8. Companies that process data for us</h2>
      <p>We use these companies&apos; services to run SubTube.</p>
      <ul>
        <li>
          <b>Oracle Cloud</b> (Tokyo, Japan): hosts the server. The stored data and records in section 2 and the
          backups in
          section 7 are kept here.
        </li>
        <li>
          <b>Cloudflare, Inc.</b> (USA, worldwide network): carries traffic between your browser or app and the server.
          Connection information, including your IP address, and the content of that traffic pass through it.
        </li>
        <li>
          <b>Functional Software, Inc.</b> (Sentry, USA): error reports (section 4).
        </li>
        <li>
          <b>Google LLC</b> (USA): sign-in and the YouTube API (section 1), usage statistics (section 5), and the
          player and thumbnails (section 6).
        </li>
      </ul>

      <h2>9. Changes to this policy</h2>
      <p>
        2026-12-26: Section 1 now explains that we look up the channel ID and name when you share a video with SubTube to
        add its channel to your feed. Starting with Android app version 1.0.5, we no longer send an installation ID in
        error reports.
      </p>
      <p>
        2026-12-22: We shortened the time it takes to delete your account file and all backup copies after you disconnect to
        within 7 days. Revoking access at Google alone now also leads to your account file being deleted. Error reports from the web pages no
        longer include what you did just before the error, or the video IDs and searches in addresses. We deleted the
        account file copies left on the previous server on 2026-12-22.
      </p>
      <p>
        2026-12-22: We added details on like and dislike records, the &ldquo;Watch later&rdquo; playlist ID, request
        records,
        server logs, what error reports contain, usage statistics, what remains after deletion, and the companies
        that process
        data for us. We also corrected the location and encryption of the server we moved to on 2026-12-16, and how
        long video
        information is cached.
      </p>

      <h2>10. Contact</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </>
  );
}
