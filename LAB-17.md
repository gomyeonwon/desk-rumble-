# Issue #17 · 실험판 배포

cf025761f789e11e800b15362bb8f84c5b33e99c에서 분기했다. 이 배포 커밋에서 아래 명령을 실행한다. 기존 파일은 그대로 두고 실험판 HTML에 버전과 탐색 링크만 추가한다. 목록은 public/play/lab-versions/index.html에 보관한다. 다음 버전은 새 디렉터리와 목록 항목으로 추가한다. 검증 실패 후보는 해당 브랜치와 재현 기록을 보존하고 실행 목록에서 제외한다.

```sh
git worktree add --detach ../physics 644714793eeca05068b49a4b1e3cc710b28b8b8f
git worktree add --detach ../photo 44ddd93758db60016ace6287f6ceeb7e216b9936
(cd ../physics && npm ci && npm run lab:build)
(cd ../photo && npm ci && npm ci --prefix lab/photo && npm run photo:stage)
python3 lab/stage-v2.py ../physics ../photo
git diff --exit-code -- public/play
base64 -d game.html.gz.b64 | gzip -d > public/index.html
echo 'cc87ba6c7b0e3cbc056c7648dd8842b0e2b2d32e72e976f7c58f342d49aacf40  public/index.html' | sha256sum -c -
python3 -m http.server 8100 -b 127.0.0.1 -d public
```

별도 터미널에서 아래와 같이 #11 검사의 경로만 v2로 바꾼다.

```sh
sed 's|-lab/?qa|-lab-v2/?qa|' test/lab-touch.js > ../photo/touch17.js
node ../photo/touch17.js
```

- 두 실험판에서 Chromium 모바일 844×390 이동·잡기·점프 동시 입력, 취소, 화면 회전, 재시작 통과. 100/200/300 ms 간격의 연속 탭에서 배율 1, 불필요한 클릭 0. 빈 PNG에서 평면 대체 후 경기 진입.
- 쿼리 없는 목록에서 각 링크를 터치해 진입하고 조작 및 기존판 복귀 확인. PHOTO는 lab/photo/fixtures.js의 합성 desk PNG로 WASM 분석과 6인 경기 시작 확인. 로컬 blob과 같은 출처 GET만 관찰.
- 새 게임 파일 14개를 HTTP 응답 본문과 대조. wasm은 application/wasm, js와 mjs는 text/javascript, onnx는 application/octet-stream, json은 application/json. 원본 해시 일치. iPhone과 WebGPU는 미검증. 실험별 제약은 목록에 기재.
