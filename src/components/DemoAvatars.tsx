"use client";
// Tells every PersonAvatar below it whether this is the public demo (then the made-up people get their pictures).
import { createContext, useContext } from "react";

const Ctx = createContext(false);
export const DemoAvatarsProvider = ({ demo, children }: { demo: boolean; children: React.ReactNode }) => <Ctx.Provider value={demo}>{children}</Ctx.Provider>;
export const useDemoAvatars = () => useContext(Ctx);
