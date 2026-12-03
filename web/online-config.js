// 타이틀 접속자 수에 쓰는 Firebase 웹 설정 (docs/online-count.md 순서대로 만든 뒤 값을 넣는다)
// apiKey는 비밀번호가 아니라 프로젝트 이름표라 공개 저장소에 두어도 된다. 접근은 firebase/firestore.rules가 막는다.
// null이면 접속자 수 기능을 쓰지 않는다(타이틀에 아무것도 표시하지 않음).
window.ONLINE_CONFIG = { apiKey: 'AIzaSyD5n6oXQZ_4zfMenetqCqx3Ran-8RaGvcw', projectId: 'digimonchamp-online' }; // 형규 프로젝트 (2026-12-03)
// 예: window.ONLINE_CONFIG = { apiKey: 'AIza...', projectId: 'digimonchamp-online' };
