import { NavLink, Link } from "react-router-dom";

export default function Navbar() {
  return (
    <header className="sticky top-0 z-50 bg-gray-950/90 backdrop-blur-md shadow-md border-b border-gray-800">
      <div className="max-w-7xl mx-auto flex items-center justify-between px-6 py-4">
        {/* 🌀 Logo / Site Name */}
        <Link to="/" className="text-2xl font-bold text-white">
          <span className="text-green-500">Upel</span>Film
        </Link>

        {/* 🧭 Navigation */}
        <nav className="flex items-center gap-6">
          {["Home"].map((item) => (
            <NavLink
              key={item}
              to={item === "Home" ? "/" : `/${item.toLowerCase().replace(" ", "-")}`}
              className={({ isActive }) =>
                `text-sm sm:text-base transition-all duration-300 ${
                  isActive ? "text-green-400 font-semibold" : "text-gray-300 hover:text-white"
                }`
              }
            >
              {item}
            </NavLink>
          ))}
        </nav>

        {/* 📚 My List */}
        <Link
          to="/mylist"
          className="bg-green-500 hover:bg-green-600 text-white font-semibold px-4 py-2 rounded-lg shadow-md transition-all duration-300"
        >
          📚 My List
        </Link>
      </div>
    </header>
  );
}
