import { Routes, Route } from "react-router-dom";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import AnimeDetail from "./pages/AnimeDetail";
import Genre from "./pages/Genre";
import Status from "./pages/Status";
import MyList from "./pages/MyList";

function App() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-950 via-gray-900 to-gray-800 text-gray-100">
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/anime/:id" element={<AnimeDetail />} />
        <Route path="/genre/:id/:name" element={<Genre />} />
        <Route path="/status/:status" element={<Status />} />
        <Route path="/mylist" element={<MyList />} />
      </Routes>
    </div>
  );
}

export default App;
