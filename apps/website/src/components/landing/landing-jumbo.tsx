import Image from "next/image";
import appstore from "@/assets/images/appstore.jpg";
import playstore from "@/assets/images/playstore.jpg";
import { Button } from "../ui/button";

export default function LandingJumbo() {
  return (
    <section id="home" className="pt-[42px] relative overflow-y-hidden lg:pb-4">
      <article className="landing-container">
        <div className="flex flex-col max-w-[900px] mx-auto gap-16 text-center">
          <div className="flex flex-col gap-4">
            <p className="w-fit mx-auto text-lil-dark-blue text-sm -tracking-[0.14px] py-[10px] px-4 rounded-3xl bg-lil-dark-blue-100">
              Play solo or with your squad
            </p>
            <h1 className="text-dm-l2 text-6xl lg:text-[64px] -tracking-[1.92px]">
              Bank on your skill with{" "}
              <span className="text-lil-dark-blue italic font-semibold">
                <span>S</span>
                <span>killgap</span>
              </span>
            </h1>
            <p className="text-grey-700 max-w-[711px] mx-auto">
              Win money competing against the best in the world using your skill
              on your favorite console, mobile games or sports. Bet on yourself,
              play online or play offline at a mutual venue
            </p>

            <div className="flex flex-col items-center justify-center my-8">
              <h2 className="text-2xl font-bold mb-4">Get It On</h2>
              <div className="flex flex-wrap items-center justify-center gap-2 gap-x-4">
                <a
                  href="https://apps.apple.com/ng/app/skillgap-app/id6760603637"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center text-white rounded-lg"
                >
                  <Image
                    src={appstore}
                    alt="Download on the App Store"
                    width={200}
                    height={80}
                  />
                </a>
                {/* <a
                  href="https://play.google.com/store/apps/details?id=YOUR_APP_PACKAGE"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center text-white rounded-lg "
                >
                  <Image
                    src={playstore}
                    alt="Download on the playStore"
                    width={200}
                    height={80}
                  />
                </a> */}
                <a
                  href="https://skillgap.co/downloads/app-v1.0.3.apk"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center text-white rounded-lg "
                >
                  <Button className="h-15 rounded-lg bg-gray-950 hover:bg-black text-lg">
                    <Image
                      src={`/images/google-play.png`}
                      alt="Download on the playStore"
                      width={35}
                      height={35}
                    />
                    Download App
                  </Button>
                </a>
              </div>
            </div>
          </div>

          <Image
            src="https://res.cloudinary.com/dv3jszmrc/image/upload/v1715622209/landing-jumbo_aqfjrq.png"
            alt="landing-jumbo"
            width={900}
            height={387}
            className="lg:scale-110 animate-jumbo-bounce hover:animate-jumbo-bounce w-full h-auto"
          />
        </div>
      </article>
      <div className="absolute left-0 w-full overflow-x-hidden h-full top-0 flex items-center justify-between pointer-events-none">
        <Image
          src="https://res.cloudinary.com/dv3jszmrc/image/upload/v1715622201/jumbo-blur-left_mqacis.png"
          width={491}
          height={676}
          alt="jumbo-blur-left"
        />
        <Image
          src="https://res.cloudinary.com/dv3jszmrc/image/upload/v1715622194/jumbo-blur-right_sqr2os.png"
          width={542}
          height={676}
          alt="jumbo-blur-right"
        />
      </div>
    </section>
  );
}
