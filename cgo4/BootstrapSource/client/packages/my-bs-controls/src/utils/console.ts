// export const consoleLog = console.log.bind(console);
// export const consoleWarn = console.warn.bind(console);
// export const consoleError = console.error.bind(console);
// Condition check karne wala single function (returns true or false)
// Isko aap file ke top par rakh sakte hain
// Agar isko "" kar denge, toh saare logs print hone lagenge
const FILTER_TAG = "";
const shouldLog = (args: any[]): boolean => {
    // Agar FILTER_TAG khali hai, toh bina check kiye saare logs allow karo (true)
    if (!FILTER_TAG) {
        return true;
    }
    const firstParam = args[0];
    // Agar FILTER_TAG me value hai, toh check karo ki firstParam string hai aur match karta hai ya nahi
    // .includes() lagane se agar "[pageModule] onChange" bhi hua toh chal jayega
    return typeof firstParam === "string" && firstParam.includes(FILTER_TAG);
};
export const consoleLog = (...args: any[]) => {
    if (shouldLog(args))
        console.log(...args);
};
export const consoleWarn = (...args: any[]) => {
    if (shouldLog(args))
        console.warn(...args);
};
export const consoleError = (...args: any[]) => {
    if (shouldLog(args))
        console.error(...args);
};
