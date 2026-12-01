import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Browse from './pages/Browse'
import AddOS from './pages/AddOS'
import OSDetail from './pages/OSDetail'
import ReleaseDetail from './pages/ReleaseDetail'
import Suggest from './pages/Suggest'
import Settings from './pages/Settings'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Browse />} />
          <Route path="add" element={<AddOS />} />
          <Route path="os/:id" element={<OSDetail />} />
          <Route path="os/:id/releases/:releaseId" element={<ReleaseDetail />} />
          <Route path="suggest" element={<Suggest />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
