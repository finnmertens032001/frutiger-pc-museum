/** The .BAS files on the hard disk. The two games start with the line QBasic recognises (see win31QBasic). */

export const GORILLAS_BAS = `' Q B a s i c   G o r i l l a s
'
' Your mission is to hit your opponent with the exploding banana
' by varying the angle and power of your throw, taking into
' account wind speed, gravity, and the city skyline.
'
' To run this game, press Shift+F5.
' To exit QBasic, press Alt, F, X.
'
' The wind speed is shown by a directional arrow at the bottom
' of the playing field, its length relative to its strength.

DEFINT A-Z

DECLARE SUB DoSun (Mouth)
DECLARE SUB DrawBan (xc#, yc#, r, bc)
DECLARE SUB DrawGorilla (x, y, arms)
DECLARE SUB ExplodeGorilla (x#, y#)
DECLARE SUB GetInputs (Player1$, Player2$, NumGames)
DECLARE SUB GorillaIntro (Player1$, Player2$)
DECLARE SUB Intro ()
DECLARE SUB MakeCityScape (BCoor() AS ANY)
DECLARE SUB PlaceGorillas (BCoor() AS ANY)
DECLARE SUB PlayGame (Player1$, Player2$, NumGames)
DECLARE SUB VictoryDance (Player)
DECLARE FUNCTION DoShot (PlayerNum, x, y)
DECLARE FUNCTION PlotShot (StartX, StartY, Angle#, Velocity, PlayerNum)

CONST SPEEDCONST = 500
CONST TRUE = -1
CONST FALSE = NOT TRUE
CONST HITSELF = 1
CONST BACKATTR = 0
CONST OBJECTCOLOR = 1
CONST WINDOWCOLOR = 14
CONST SUNATTR = 3
CONST SUNHAPPY = FALSE
CONST SUNSHOCK = TRUE
CONST RIGHTUP = 1
CONST LEFTUP = 2
CONST ARMSDOWN = 3

DIM SHARED GorillaX(1 TO 2)
DIM SHARED GorillaY(1 TO 2)
DIM SHARED gravity#
DIM SHARED Wind

Intro
GetInputs Name1$, Name2$, NumGames
GorillaIntro Name1$, Name2$
PlayGame Name1$, Name2$, NumGames
END
`;

export const NIBBLES_BAS = `' Q B a s i c   N i b b l e s
'
' Nibbles is a game for one or two players.  Navigate your snakes
' around the game board trying to eat up numbers while avoiding
' running into walls or other snakes.  The more numbers you eat up,
' the more points you gain and the longer your snake becomes.
'
' To run this game, press Shift+F5.
' To exit QBasic, press Alt, F, X.

DEFINT A-Z

DECLARE SUB Center (row, text$)
DECLARE SUB DrawScreen ()
DECLARE SUB EraseSnake (snake() AS ANY, snakeBod() AS ANY, snakeNum)
DECLARE SUB GetInputs (NumPlayers, speed, diff$, monitor$)
DECLARE SUB InitColors ()
DECLARE SUB Intro ()
DECLARE SUB Level (WhatToDO, sammy() AS ANY)
DECLARE SUB PlayNibbles (NumPlayers, speed, diff$)
DECLARE SUB PrintScore (NumPlayers, score1, score2, lives1, lives2)
DECLARE SUB Set (row, col, acolor)
DECLARE SUB SpacePause (text$)
DECLARE SUB SparklePause ()
DECLARE FUNCTION PointIsThere (row, col, backColor)
DECLARE FUNCTION StillWantsToPlay ()

CONST TRUE = -1
CONST FALSE = NOT TRUE
CONST MAXSNAKELENGTH = 1000
CONST STARTOVER = 1
CONST SAMELEVEL = 2
CONST NEXTLEVEL = 3

DIM SHARED arena(1 TO 50, 1 TO 80)
DIM SHARED curLevel, colorTable(10)

RANDOMIZE TIMER
Intro
GetInputs NumPlayers, speed, diff$, monitor$
DrawScreen
DO
    PlayNibbles NumPlayers, speed, diff$
LOOP WHILE StillWantsToPlay
END
`;

/** A program small enough to read and change: it runs in the interpreter as written. */
export const GUESS_BAS = `' GUESS.BAS - guess the number
RANDOMIZE TIMER
CLS
COLOR 14
PRINT "I am thinking of a number from 1 to 100."
COLOR 7
secret = INT(RND * 100) + 1
tries = 0
DO
    INPUT "Your guess"; guess
    tries = tries + 1
    IF guess < secret THEN
        PRINT "Too low."
    ELSEIF guess > secret THEN
        PRINT "Too high."
    END IF
LOOP UNTIL guess = secret
SOUND 880, 2
SOUND 1320, 4
PRINT "You got it in"; tries; "tries."
`;

export const SKYLINE_BAS = `' SKYLINE.BAS - draws a city at night
SCREEN 12
RANDOMIZE TIMER
FOR i = 1 TO 120
    PSET (INT(RND * 640), INT(RND * 300)), 15
NEXT i
CIRCLE (540, 70), 30, 14
PAINT (540, 70), 14, 14
x = 0
DO WHILE x < 640
    w = 30 + INT(RND * 40)
    h = 80 + INT(RND * 220)
    c = 1 + INT(RND * 3)
    LINE (x, 479 - h)-(x + w, 479), c, BF
    FOR wy = 479 - h + 8 TO 470 STEP 14
        FOR wx = x + 5 TO x + w - 8 STEP 10
            IF RND > .4 THEN LINE (wx, wy)-(wx + 4, wy + 7), 14, BF
        NEXT wx
    NEXT wy
    x = x + w + 3
LOOP
LOCATE 1, 1
PRINT "Press any key"
SLEEP
SCREEN 0
`;
