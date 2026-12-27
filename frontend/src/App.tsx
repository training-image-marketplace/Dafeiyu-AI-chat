import { BrowserRouter, Route, Routes } from '@modern-js/runtime/router';
import ChatPage from './routes/page';
import './index.css';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ChatPage />} />
      </Routes>
    </BrowserRouter>
  );
}
