"use client";

import { useEffect } from "react";

export default function SupportChatPage() {
  useEffect(() => {
    window.location.href = "https://tawk.to/chat/69fc494a381d8a1c3101a4d8/1jo0nsj5c";
  }, []);

  return (
    <div style={{ 
      height: "100vh", 
      width: "100%", 
      display: "flex", 
      justifyContent: "center", 
      alignItems: "center",
      fontFamily: "sans-serif"
    }}>
      <p>Redirecting to support chat...</p>
    </div>
  );
}


// "use client";

// import { Suspense } from "react";
// import Script from "next/script";
// import { useSearchParams } from "next/navigation";

// function SupportChatContent() {
//   const searchParams = useSearchParams();
//   const name = searchParams.get("name") || "";
//   const email = searchParams.get("email") || "";

//   return (
//     <div style={{ height: "100vh", width: "100%" }}>
//       <Script id="tawk-script" strategy="afterInteractive">
//         {`
//           var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();

//           Tawk_API.visitor = {
//             name: ${JSON.stringify(name)},
//             email: ${JSON.stringify(email)}
//           };

//           Tawk_API.onLoad = function() {
//             Tawk_API.maximize();
//           };

//           (function(){
//             var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
//             s1.async=true;
//             s1.src='https://embed.tawk.to/69fc494a381d8a1c3101a4d8/1jo0nsj5c';
//             s1.charset='UTF-8';
//             s1.setAttribute('crossorigin','*');
//             s0.parentNode.insertBefore(s1,s0);
//           })();
//         `}
//       </Script>
//     </div>
//   );
// }

// export default function SupportChatPage() {
//   return (
//     <Suspense fallback={<div style={{ height: "100vh", width: "100%" }} />}>
//       <SupportChatContent />
//     </Suspense>
//   );
// }
