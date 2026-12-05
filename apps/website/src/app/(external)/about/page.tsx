import LandingFooter from "@/components/landing/landing-footer";
import LandingHeader from "@/components/landing/landing-header";
import { Fragment } from "react";

export default function AboutPage() {
  return (
    <Fragment>
      <LandingHeader />
      <main className="pt-[144px] pb-20">
        <div className="landing-container max-w-4xl mx-auto p-4">
          <h1 className="text-3xl font-bold mb-4">About Skillgap.co</h1>
          <p className="mb-4 text-grey-700 text-lg">
            Skillgap.co is a tech company focused on rewarding individual skill. As a global leader in esports and sports, we pride ourselves on creating passive income for individuals with exceptional talent, as well as a sustainable platform for competitive contests.
          </p>
          <p className="mb-4 text-grey-700 text-lg">
            With a distinct vision within the team, we invest in research and apply different philosophies to create a unique brand for gifted individuals. We look forward to breaking more barriers in esports and sports.
          </p>
          <p className="mt-8 font-semibold text-xl text-lil-dark-blue">
            Skillgap.co is the property of Bosslife Group LLC.
          </p>
        </div>
      </main>
      <LandingFooter />
    </Fragment>
  );
}
