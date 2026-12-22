import { lazy, Suspense, useRef } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import MainLayout from "./layouts/MainLayout";
const Home = lazy(() => import("./pages/Home"));
const MovieDetail = lazy(() => import("./pages/MovieDetail"));
const TVDetail = lazy(() => import("./pages/TVDetail"));
const Genre = lazy(() => import("./pages/Genre"));
const Status = lazy(() => import("./pages/Status"));
const Category = lazy(() => import("./pages/Category"));
const AllList = lazy(() => import("./pages/AllList"));
const PersonDetail = lazy(() => import("./pages/PersonDetail"));
const MyList = lazy(() => import("./pages/MyList"));
const Search = lazy(() => import("./pages/Search"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PrivacyPolicy = lazy(() => import("./pages/legal/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/legal/TermsOfService"));
const DMCA = lazy(() => import("./pages/legal/DMCA"));
const CookiePolicy = lazy(() => import("./pages/legal/CookiePolicy"));
const AgeGate = lazy(() => import("./pages/legal/AgeGate"));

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
        <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#0a0a0f" }} />}>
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
        </Suspense>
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
