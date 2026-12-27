// Plain lines used when 105B fails.
import type { Line } from "../types";

export const STEPS: { step: Line; smaller: Line }[] = [
  {
    step: {
      hinglish: "Sirf pehla hissa kholo, aur bolo ki usmein karna kya hai.",
      speech: "सिर्फ़ पहला हिस्सा खोलो, और बोलो कि उसमें करना क्या है.",
      english: "Open just the first part, and say what it asks you to do.",
    },
    smaller: {
      hinglish: "Bas usko khol ke saamne rakho.",
      speech: "बस उसको खोल के सामने रखो.",
      english: "Just open it and keep it in front of you.",
    },
  },
  {
    step: {
      hinglish: "Ab uska ek chhota tukda poora karo.",
      speech: "अब उसका एक छोटा टुकड़ा पूरा करो.",
      english: "Now finish one small piece of it.",
    },
    smaller: {
      hinglish: "Us tukde ki sirf pehli line karo.",
      speech: "उस टुकड़े की सिर्फ़ पहली line करो.",
      english: "Do only the first line of that piece.",
    },
  },
  {
    step: {
      hinglish: "Jahan atke ho, wo jagah ek line mein bolo.",
      speech: "जहाँ अटके हो, वो जगह एक line में बोलो.",
      english: "Say in one line where you are stuck.",
    },
    smaller: {
      hinglish: "Bas bolo, sabse mushkil hissa kaunsa hai.",
      speech: "बस बोलो, सबसे मुश्किल हिस्सा कौनसा है.",
      english: "Just say which part is the hardest.",
    },
  },
];

export const CHECK: Line = {
  hinglish: "Abhi jo kiya, usmein kahan sochna pada, aur kyun?",
  speech: "अभी जो किया, उसमें कहाँ सोचना पड़ा, और क्यों?",
  english: "In what you just did, where did you have to stop and think, and why?",
};
