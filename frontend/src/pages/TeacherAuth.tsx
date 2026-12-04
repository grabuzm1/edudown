import Register from './Register'

// /auth — только регистрация учительского аккаунта. Вход для всех — на /login.
export default function TeacherAuth() {
  return <Register lockedRole="teacher" />
}

