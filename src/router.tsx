import { createBrowserRouter } from 'react-router-dom'
import { WelcomePage } from './visitor/WelcomePage'
import { AdminLandingPage } from './admin/AdminLandingPage'
import { NotFoundPage } from './shared/NotFoundPage'
import { QuestPage } from './visitor/QuestPage'

export const router = createBrowserRouter([
  { path: '/', element: <WelcomePage /> },
  { path: '/quest/:accessCode', element: <QuestPage /> },
  { path: '/admin/*', element: <AdminLandingPage /> },
  { path: '*', element: <NotFoundPage /> },
])
