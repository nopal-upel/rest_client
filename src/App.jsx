import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import MainLayout from "./layouts/MainLayout";
import Home from "./pages/Home";
import MovieDetail from "./pages/MovieDetail";
import TVDetail from "./pages/TVDetail";
import Genre from "./pages/Genre";
import Status from "./pages/Status";
import Category from "./pages/Category";
import AllList from "./pages/AllList";
import PersonDetail from "./pages/PersonDetail";
import MyList from "./pages/MyList";
import Search from "./pages/Search";
import NotFound from "./pages/NotFound";

const pageVariants = {
  initial: {
    opacity: 0,
    y: 24,
    scale: 0.98,
    rotateX: 4,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    rotateX: 0,
  },
  exit: {
    opacity: 0,
    y: -16,
    scale: 0.98,
    rotateX: -4,
  },
};

const pageTransition = {
  type: "tween",
  ease: [0.25, 0.46, 0.45, 0.94],
  duration: 0.4,
};

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        variants={pageVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={pageTransition}
        style={{ perspective: "1200px", transformStyle: "preserve-3d" }}
      >
        <Routes location={location}>
          <Route path="/"              element={<Home />} />
          <Route path="/movie/:id"     element={<MovieDetail />} />
          <Route path="/tv/:id"        element={<TVDetail />} />
          <Route path="/genre/:id/:name" element={<Genre />} />
          <Route path="/status/:status"  element={<Status />} />
          <Route path="/category/:category" element={<Category />} />
          <Route path="/series/:kind" element={<AllList />} />
          <Route path="/person/:id" element={<PersonDetail />} />
          <Route path="/mylist"        element={<MyList />} />
          <Route path="/search"        element={<Search />} />
          <Route path="*"              element={<NotFound />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <MainLayout>
      <AnimatedRoutes />
    </MainLayout>
  );
}
