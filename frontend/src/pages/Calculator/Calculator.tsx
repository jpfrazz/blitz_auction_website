import React from 'react';
import Header from '../../shared/components/Header';
import './Calculator.scss';

const CALCULATOR_SRC =
  '/damage-calc/index.html?data=emeraldblitz&gen=8&dmgGen=8&types=6&noSwitch=1&evs=0&view=calculator';

const Calculator: React.FC = () => {
  return (
    <>
      <Header />
      <main className="calculator-page-main">
        <iframe
          src={CALCULATOR_SRC}
          title="Emerald Blitz Damage Calculator"
          className="calculator-page-frame"
        />
      </main>
    </>
  );
};

export default Calculator;
