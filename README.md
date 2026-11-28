# 셜록의 사건 기록부

HTML, CSS, JavaScript로 만든 레크리에이션 진행용 퀴즈 보드입니다. 설치하거나 빌드할 패키지는 없습니다.

## 시작하기

1. index.html을 브라우저에서 열거나, 이 폴더에서 정적 서버를 실행합니다.
   - Python이 설치되어 있다면 이 폴더에서 `python -m http.server 8000`을 실행하고 http://localhost:8000 에 접속합니다.
2. 오른쪽 위 **게임 설정**에서 팀 이름과 팀 수를 조정합니다. 처음에는 1팀부터 8팀까지 준비되어 있습니다.
3. **문제 관리**에서 문제와 진행자 정답을 필요한 만큼 입력합니다. 청각 단서 1번에는 기본 음원, 시각 단서 1번에는 기본 이미지가 등록되어 있습니다. 나머지 문제 내용은 공란입니다. 청각 단서의 각 문제에는 MP3 등 음원 파일을 따로 선택할 수 있습니다. 앞의 세 유형은 20·30·50·100점이며, 네 번째 유형의 배점은 문제마다 나중에 정할 수 있습니다.
4. 현재 차례를 확인하고 사건 보드의 점수를 선택합니다. 문제 화면에서 도전 팀을 선택해 정답 또는 오답을 기록합니다.
5. 오답이면 해당 팀에서 문제 배점의 절반을 차감하고 아직 도전하지 않은 다음 팀으로 차례가 넘어갑니다. 같은 문제에서 틀린 팀은 모두 동일하게 감점되며, 정답을 맞힌 팀은 원래 배점 전부를 받습니다. 한 팀은 같은 문제에 한 번만 도전할 수 있습니다. 모든 팀이 오답이면 다른 문제를 선택하세요. 필요하면 현재 차례나 도전 가능한 팀을 직접 바꿀 수 있습니다.
6. 잘못 기록했다면 오른쪽 위 **되돌리기**를 눌러 가장 최근 점수 기록을 취소합니다. 순위는 동점이면 같은 등수로 표시됩니다.

## 저장과 백업

- 팀, 점수, 문제와 진행 상황은 현재 브라우저에 자동 저장됩니다. 같은 브라우저의 같은 주소를 사용하는 탭에는 변경이 반영되지만, 다른 기기나 다른 브라우저와 실시간으로 공유되지는 않습니다.
- **게임 설정 → 기록 관리**에서 JSON 백업을 저장하고 불러올 수 있습니다. 행사 전에 백업을 권장합니다. 백업에는 문제와 정답도 포함됩니다.
- 청각 단서에서 추가한 음원은 파일당 최대 25MB이며, 현재 브라우저에 저장됩니다. 게임 백업에는 직접 등록한 음원도 포함됩니다. 기본 음원은 사이트 파일에 포함되어 있습니다.
- 기존 보드를 사용했다면 팀 이름과 점수는 유지하고 문제와 도전 기록은 새 보드로 분리합니다. 같은 브라우저에 남아 있는 이전 기록은 **기록 관리 → 이전 보드 백업 저장**에서 내려받을 수 있습니다. 이전 형식의 백업을 가져올 때는 팀과 점수만 새 빈 보드로 옮깁니다.
- **점수와 진행 기록 초기화**는 점수, 도전 기록, 해결 상태를 지우고 팀 이름과 문제 내용은 유지합니다.
- 정답과 오답에 화면 효과와 효과음이 나옵니다. 효과음은 화면 위쪽 버튼에서 켜거나 끌 수 있습니다.
- 이 사이트에는 로그인이나 서버 저장소가 없습니다. 진행자 기기에서 사용하도록 만든 버전이며, 정답을 비밀 데이터로 보호하지 않습니다.

## GitHub와 Vercel에 올리기

이 폴더의 파일들을 GitHub 저장소에 올리고 Vercel에서 해당 저장소를 연결하면 됩니다. 정적 사이트이므로 프레임워크나 빌드 명령은 필요 없습니다. 저장소 안의 하위 폴더로 올린 경우 Vercel의 Root Directory를 이 폴더로 지정하세요.

브라우저 저장소는 주소별로 구분됩니다. 로컬에서 설정한 문제나 점수를 배포된 주소에서도 쓰려면 먼저 백업한 뒤 배포 주소에서 불러오세요.

## 파일

- index.html — 화면 구조
- styles.css — 탐정 테마와 반응형 화면
- app.js — 게임 진행, 편집, 저장, 백업
- audio-library.js — 청각 문제에 추가한 음원 저장
- magnetic.js — 문제 칸의 자석 효과
- assets/audio/clue-01.mp3 — 청각 단서 1번 기본 음원
- assets/images/clue-01.png — 시각 단서 1번 기본 이미지
- assets/sherlock-engraving.png — 셜록 홈즈 테마 삽화
- assets/sherlock-fallback.svg — 삽화 파일을 불러올 수 없을 때 표시하는 대체 그림

문제 칸의 움직임은 [DesignBookmark Magnetic Button](https://designbookmark.com/motion-src/magnetic-button/)을 참고했습니다. 원본 버튼에 사용된 본체·글자·크기의 스프링 값은 유지하고, 촘촘한 퀴즈 보드에서 다른 버튼을 가리지 않도록 이동 거리만 제한했습니다. 시스템의 움직임 줄이기 설정이 켜져 있거나 터치 중심 기기에서는 자석 효과를 사용하지 않습니다.

## 삽화 제작 정보

내장 이미지 생성 도구를 사용해 투명 배경의 셜록 테마 삽화를 만들었습니다. 사용한 프롬프트:

> Use case: illustration-story. Asset type: transparent decorative illustration for a Sherlock Holmes themed detective quiz website. Create one cohesive vintage Victorian engraved illustration: the unmistakable side-profile silhouette of a detective wearing a deerstalker hat and holding a curved smoking pipe, with a small open detective notebook and pencil in the foreground. Restrained antique brass and muted parchment linework with deep forest-green shadows, crisp silhouette, atmospheric cross-hatching, beautifully crafted editorial etching. The image will sit over a dark forest-green interface, so use enough warm gold and ivory highlights to keep the figure readable. Isolated subject on a genuinely transparent background, no rectangular backing, no frame, no text, no logo, no watermark.
