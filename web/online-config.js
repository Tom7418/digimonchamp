// 타이틀 접속자 수에 쓰는 Firebase 웹 설정 (docs/online-count.md 순서대로 만든 뒤 값을 넣는다)
// apiKey는 비밀번호가 아니라 프로젝트 이름표라 공개 저장소에 두어도 된다. 접근은 firebase/firestore.rules가 막는다.
// null이면 접속자 수 기능을 쓰지 않는다(타이틀에 아무것도 표시하지 않음).
window.ONLINE_CONFIG = { apiKey: 'AIzaSyD5n6oXQZ_4zfMenetqCqx3Ran-8RaGvcw', projectId: 'digimonchamp-online' }; // 형규 프로젝트 (2026-12-03)
// 예: window.ONLINE_CONFIG = { apiKey: 'AIza...', projectId: 'digimonchamp-online' };
// 계정 저장의 구글 로그인 단추에 쓰는 웹 클라이언트 ID (docs/cloud-save.md 순서로 받는다). 비밀번호가 아니라 공개해도 되는 값이다.
// null이면 구글 단추를 숨기고 이메일 로그인만 보인다.
window.GOOGLE_CLIENT_ID = '671039938945-jcc6pnbh6qje5o81nud77pv31cir2493.apps.googleusercontent.com'; // 형규 프로젝트 웹 클라이언트 (2026-12-19)
