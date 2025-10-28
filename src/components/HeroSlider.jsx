import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { getTopAnime } from "../api/jikan";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";

export default function HeroSlider() {
  const [animes, setAnimes] = useState([]);

  useEffect(() => {
    const fetchTop = async () => {
      const data = await getTopAnime();
      setAnimes(data.slice(0, 5));
    };
    fetchTop();
  }, []);

  if (animes.length === 0) return null;

  return (
    <div className="relative w-full h-[60vh] md:h-[75vh] overflow-hidden">
      <Swiper
        modules={[Autoplay, Pagination]}
        autoplay={{ delay: 4000 }}
        pagination={{ clickable: true }}
        loop={animes.length > 3}
        className="h-full"
      >
        {animes.map((anime) => (
          <SwiperSlide key={anime.mal_id}>
            <div
              className="w-full h-full bg-cover bg-center flex items-end"
              style={{
                backgroundImage: `url(${anime.images?.jpg?.large_image_url})`,
              }}
            >
              <div className="bg-gradient-to-t from-black via-black/40 to-transparent w-full p-6 md:p-10">
                <motion.h2
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.8 }}
                  className="text-white text-2xl md:text-5xl font-extrabold mb-2 drop-shadow-lg"
                >
                  {anime.title}
                </motion.h2>
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.3, duration: 0.8 }}
                  className="text-gray-300 text-sm md:text-base max-w-2xl line-clamp-2"
                >
                  {anime.synopsis?.slice(0, 180)}...
                </motion.p>
              </div>
            </div>
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}
