# DESK RUMBLE · 0.5.3

손바닥만 한 액션 피규어 여섯 개가 겨루는 모바일 웹 생존전. 한 명이 직접 조작하고 다섯 명은 기기에서 실행되는 AI다. 서버 계정이나 카메라 권한이 필요 없다.

[3D 게임](https://desk-rumble.onrender.com/play/) · [원본 프로토타입](https://desk-rumble.onrender.com/)

## 플레이

가로 화면에서 색을 고른 다음 경기 시작을 누른다. 제목 위 WORKBENCH를 눌러 NIGHT SHIFT로 전환하면 미끄러운 커팅 매트와 방향이 바뀌는 선풍기가 추가된다.

| 화면 | 키보드 | 동작 |
| --- | --- | --- |
| 왼쪽 스틱 | WASD 또는 방향키 | 이동과 조준 |
| 잡기 | E | 근처 피규어나 소품을 들고 다시 누르면 던지기 |
| 밀기 | Space | 맨손 밀기, 소품 휘두르기, 상대 던지기 |
| 잡힌 상태에서 액션 두 번 | E 또는 Space 두 번 | 던져지기 전에 탈출 |
| 매달리기 | E | 탈락 후 근처 상대를 1.5초 감속. 재사용 6초 |
| 일시정지 | Esc | 일시정지와 재개 |

조작법은 물음표 버튼으로만 열린다. 앱 전환 중에는 경기 시간이 멈추고 돌아오면 자동으로 이어진다. 직접 일시정지한 경기는 계속하기를 누를 때까지 정지 상태를 유지한다.

책상 밖으로 떨어지거나 내구도가 소진되면 탈락한다. 빨간 원은 낙하물 경고다. 45초부터 안전 구역이 줄어든다. 75초에 여러 명이 남으면 내구도 순으로 결정한다.

## 개발

Node 24와 npm, 테스트에는 Chromium과 Python 3을 사용했다.

```sh
npm ci
npm test
npm run build
python3 -m http.server 8100 --bind 127.0.0.1
```

http://127.0.0.1:8100/dist/ 를 열고 다른 터미널에서 아래 명령을 실행한다.

```sh
CHROMIUM=/usr/bin/chromium FULL_MATCH=1 npm run qa
node test/sim.js 200
```

WebGL 2가 없으면 복원한 원본으로 이동한다. 3D 렌더링은 Three.js, 물리는 cannon-es, 글꼴은 Barlow Condensed와 Space Grotesk를 사용한다. 배포 폴더에 각 라이선스가 있다.

소스는 src에 있다. dist는 임시 결과물이며 public/play는 현재 Render 설정에 맞춘 배포본이다. 배포 전 npm run stage로 갱신한다. 자세한 동작과 제약은 [개발 기록](DEVELOPMENT.md)에 정리했다.
