import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import { Home } from "./Home";
import { Generation } from "./Generation";

function App() {

  return (
    <>
      <BrowserRouter>
        <main className="font-sans bg-gray-200 min-h-screen">
          <div id="header" className="bg-gray-800">
            <h1 className="text-white text-3xl font-bold text-center p-1">
              Software Testing Assistance System
            </h1>
            <nav className="text-gray-400 flex gap-4 justify-center text-xl p-1">
              <NavLink to="/" className={({ isActive }) =>
                  isActive ? "text-white" : "hover:text-white"
                }>
                Home
              </NavLink>
              <NavLink to="/generation" className={({ isActive }) =>
                  isActive ? "text-white" : "hover:text-white"
                }>
                Generation
              </NavLink>
              <NavLink to="/execution" className={({ isActive }) =>
                  isActive ? "text-white" : "hover:text-white"
                }>
                Execution
              </NavLink>
              <NavLink to="/evaluation" className={({ isActive }) =>
                  isActive ? "text-white" : "hover:text-white"
                }>
                Evaluation
              </NavLink>
            </nav>
          </div>

          <Routes>
            <Route path="/" element={<Home />}></Route>
            <Route path="/generation" element={<Generation />}></Route>
          </Routes>
        </main>
      </BrowserRouter>
    </>
  );
}

export default App;
