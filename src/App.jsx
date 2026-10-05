import { useRef } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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
import PrivacyPolicy from "./pages/legal/PrivacyPolicy";
import TermsOfService from "./pages/legal/TermsOfService";
import DMCA from "./pages/legal/DMCA";
import CookiePolicy from "./pages/legal/CookiePolicy";
import AgeGate from "./pages/legal/AgeGate";

const pageVariants = {
  initial: {
    opacity: 0,
    y: 24,
    scale: 0.98,
    rotateX: 4,
    filter: "blur(6px)",
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    rotateX: 0,
    filter: "blur(0px)",
  },
  exit: {
    opacity: 0,
    y: -16,
    scale: 0.98,
    rotateX: -4,
    filter: "blur(6px)",
  },
};

const pageTransition = {
  type: "tween",
  ease: [0.25, 0.46, 0.45, 0.94],
  duration: 0.45,
};
const wipeVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: [0, 1, 1, 0],
    transition: { duration: 0.9, times: [0, 0.18, 0.7, 1], ease: "easeInOut" },
  },
};

function AnimatedRoutes() {
  const location = useLocation();
  const reduce = useReducedMotion();
  const firstRender = useRef(true);
  const isFirst = firstRender.current;
  firstRender.current = false;

  return (
    <AnimatePresence mode="wait">
      {!isFirst && !reduce && (
        <motion.div
          key={`wipe-${location.pathname}`}
          className="page-wipe-overlay"
          variants={wipeVariants}
          initial="initial"
          animate="animate"
          style={{ position: "fixed", inset: 0 }}
        />
      )}
      <motion.div
        key={`page-${location.pathname}`}
        variants={pageVariants}
        initial={isFirst || reduce ? false : "initial"}
        animate="animate"
        exit={reduce ? undefined : "exit"}
        transition={reduce ? { duration: 0 } : pageTransition}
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
          {}
          <Route path="/privacy"       element={<PrivacyPolicy />} />
          <Route path="/terms"         element={<TermsOfService />} />
          <Route path="/dmca"          element={<DMCA />} />
          <Route path="/cookies"       element={<CookiePolicy />} />
          <Route path="/age-gate"      element={<AgeGate />} />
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
